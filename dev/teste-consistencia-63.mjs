// Frente 63 (consistência da IA): testes sem app e sem IA dos itens C1–C12.
// Explicação em duas camadas (v2, hash, legado), mescla atômica, achado (f), fatias do material, teto por
// documento, continuação da conversa, guia, dedupe por barreira, origem do chat e o nome do arquivo (C12).
//
// Uso: node dev/teste-consistencia-63.mjs
import { novaExplicacao, explicacaoV2, textoDaExplicacao, hashExplicacao } from "../src/explicacao-ia.js";
import { mesclar } from "../src/mesclagem.js";
import { artigosSoNoComplemento } from "../src/complementos.js";
import { fatiarPagina, construirIndice, buscarLexico, comTetoPorDocumento, TETO_POR_DOC } from "../src/busca.js";
import { consultaDeBusca } from "../src/chat-contexto.js";
import { buscarNoGuia, perguntaSobreApp } from "../src/guia.js";
import { conferirFlashcards } from "../src/flashcards-fonte.js";
import { origemDaResposta, origemValida, MAX_FONTES_ORIGEM, MAX_TITULO_ORIGEM } from "../src/chat-origem.js";
import { consolidarMultiParaQuestoes } from "../src/fontes-multi.js";
import { respostaSoDeConhecimentoGeral, numerosCitados } from "../src/chat-complemento.js";

let ok = 0, falhas = 0;
const t = (nome, cond) => { if (cond) ok++; else { falhas++; console.log("  FALHOU:", nome); } };

// ---- C1–C4: explicação v2 ---------------------------------------------------------------------
const resp = { resumido: "Certo.", detalhado: "O trecho diz que o prazo é de 15 anos.", complemento: "A doutrina chama isso de usucapião extraordinária." };
const comT = novaExplicacao(resp, { temTrecho: true });
const semT = novaExplicacao(resp, { temTrecho: false });
t("v2 com trecho: base material e complemento mantido", comT.base === "material" && comT.complemento && comT.v === 2 && explicacaoV2(comT));
t("v2 sem trecho: base geral e complemento vazio", semT.base === "geral" && semT.complemento === "" && explicacaoV2(semT));
t("h muda com a base (base entra no hash)", hashExplicacao({ ...comT, base: "geral" }) !== comT.h);
t("trocar só a base invalida o v2", !explicacaoV2({ ...comT, base: "geral" }));
t("h adulterado invalida o v2", !explicacaoV2({ ...comT, h: "00000000" }));
t("objeto misto (detalhado de aparelho antigo) invalida o v2", !explicacaoV2({ ...comT, detalhado: "Texto antigo." }));
t("legado string não é v2", !explicacaoV2("Explicação antiga"));
t("legado {resumido, detalhado} não é v2", !explicacaoV2({ resumido: "a", detalhado: "b" }));
t("textoDaExplicacao identifica o complemento", /Complemento da IA \(confira\): A doutrina/.test(textoDaExplicacao(comT)));
t("textoDaExplicacao do legado fica igual", textoDaExplicacao({ resumido: "a", detalhado: "b" }) === "b" && textoDaExplicacao("x") === "x");
t("textoDaExplicacao de v2 adulterado não mostra complemento", !/Complemento/.test(textoDaExplicacao({ ...comT, h: "x" })));

// Mescla: comentarioIA é atômico (nunca vira objeto misto campo a campo).
{
  const antigo = { resumido: "Antigo curto", detalhado: "Antigo detalhado" };
  const base = { _ts: "2026-12-01T00:00:00Z", questoes: [{ id: "q1", enunciado: "E", comentarioIA: null }] };
  const local = { _ts: "2026-12-10T00:00:00Z", questoes: [{ id: "q1", enunciado: "E", comentarioIA: comT }] };
  const remoto = { _ts: "2026-12-11T00:00:00Z", questoes: [{ id: "q1", enunciado: "E", comentarioIA: antigo }] };
  const r = mesclar({ base, local, remoto, agora: "2026-12-12T00:00:00Z" });
  const c = r.estado.questoes[0].comentarioIA;
  const inteiroLocal = JSON.stringify(c) === JSON.stringify(comT), inteiroRemoto = JSON.stringify(c) === JSON.stringify(antigo);
  t("mescla devolve um dos dois comentários inteiro, nunca misto", inteiroLocal || inteiroRemoto);
  t("mescla: se ficou o v2, ele continua íntegro", !inteiroLocal || explicacaoV2(c));
}

// ---- C5: achado (f) ---------------------------------------------------------------------------
{
  const fonte = "Art. 1.238. Aquele que... Art. 1.240. Possuir como sua área urbana... arts. 399 a 401";
  const html = `<p>O art. 1238 trata da extraordinária.</p><blockquote class="rt-complemento">Veja também o art. 400 e o art. 999.</blockquote>`;
  const r = artigosSoNoComplemento(html, fonte);
  t("(f): art. da fonte só no complemento aparece", r.includes("400"));
  t("(f): art. fora da fonte não aparece", !r.includes("999"));
  t("(f): art. já no corpo não aparece", artigosSoNoComplemento(`<p>art. 400</p><blockquote class="rt-complemento">art. 400</blockquote>`, fonte).length === 0);
}

// ---- C6: fatias e teto ------------------------------------------------------------------------
{
  const arts = Array.from({ length: 30 }, (_, i) => `Art. ${400 + i}. Regra sintética número ${i} sobre o tema ${i % 3 ? "posse" : "propriedade"} com algum texto de enchimento para dar tamanho ao dispositivo.`);
  arts[13] = "Art. 413. A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte.";
  const longo = arts.join("\n");
  const fs = fatiarPagina(longo);
  t("página longa vira várias fatias", fs.length > 1);
  t("fatias com no máximo 2× o alvo", fs.every((f) => f.length <= 1800));
  t("fatias não perdem texto", fs.join(" ").replace(/\s+/g, "").length === longo.replace(/\s+/g, "").length);
  t("página curta fica inteira", fatiarPagina("Texto curto.").length === 1);
  const fsGrande = fatiarPagina("palavra ".repeat(800));
  t("parágrafo gigante sem quebra também é cortado", fsGrande.length > 1 && fsGrande.every((f) => f.length <= 1800));
  const paginas = fs.map((texto, sub) => ({ docId: "d1", tipo: "material", titulo: "Apostila", n: null, sub, texto }));
  const idx = construirIndice(paginas);
  const r = buscarLexico(idx, "penalidade reduzida equitativamente obrigação cumprida em parte", { k: 5 });
  t("busca devolve a fatia do art. 413 em 1º", r[0] && /Art\. 413/.test(r[0].trecho));
  t("trecho da fatia vai inteiro (não recortado em 600)", r[0] && r[0].sub != null && r[0].trecho === fs[r[0].sub].replace(/\s+/g, " ").trim());

  const item = (doc, i) => ({ fonteId: doc, pagina: i, trecho: doc + i });
  const ordem = [...[1, 2, 3, 4, 5, 6].map((i) => item("A", i)), item("B", 1), item("C", 1)];
  const r8 = comTetoPorDocumento(ordem, 8);
  t("teto: no máximo 3 do A antes de B e C", r8.slice(0, 5).filter((x) => x.fonteId === "A").length === TETO_POR_DOC && r8.slice(0, 5).some((x) => x.fonteId === "B") && r8.slice(0, 5).some((x) => x.fonteId === "C"));
  t("teto: vaga que sobra é completada com o A, na ordem", r8.length === 8 && r8.slice(5).map((x) => x.pagina).join() === "4,5,6");
  t("teto: só um documento → completa até n", comTetoPorDocumento([1, 2, 3, 4, 5].map((i) => item("A", i)), 5).length === 5);
  t("teto: item sem fonteId (guia) não conta", comTetoPorDocumento([{ origem: "g" }, { origem: "h" }, ...ordem], 6).filter((x) => !x.fonteId).length === 2);
  t("teto: n menor corta", comTetoPorDocumento(ordem, 4).map((x) => x.fonteId).join("") === "AAAB");
}

// ---- C7: continuação ---------------------------------------------------------------------------
{
  const h = [{ who: "user", texto: "Qual o prazo da usucapião extraordinária no Código Civil?" }];
  const junta = (q) => consultaDeBusca(q, h) !== q;
  t("«E …» longo junta a anterior", junta("E se o possuidor tiver feito obras de caráter produtivo no imóvel?"));
  t("«Mas …» longo junta a anterior", junta("Mas qual é o prazo da usucapião especial urbana de imóvel?"));
  t("«Então, …» longo junta a anterior", junta("Então, a boa-fé não é exigida para a usucapião extraordinária no caso?"));
  t("pergunta longa e completa vai só", !junta("Explique a diferença entre posse justa e posse de boa-fé no direito civil"));
  t("«Estado …» não é continuação", !junta("Estado pode adquirir imóvel por usucapião segundo a Constituição Federal vigente?"));
  t("«Mesmo …» não é continuação", !junta("Mesmo bem público dominical pode ser objeto de usucapião segundo o STF?"));
  t("curta (≤ 6 palavras) continua juntando (D-63g)", junta("E o prazo?"));
}

// ---- C8: guia ---------------------------------------------------------------------------------
{
  t("pergunta de app é detectada", perguntaSobreApp("Como sincronizar meus dados entre aparelhos?") && perguntaSobreApp("Onde coloco a chave da IA?"));
  t("pergunta de direito não é de app", !perguntaSobreApp("Qual o prazo da usucapião extraordinária?"));
  t("guia acha sincronização", buscarNoGuia("Como sincronizar meus dados entre aparelhos?").length > 0);
  t("guia não responde pergunta de direito", buscarNoGuia("Qual o prazo da usucapião extraordinária no Código Civil?").length === 0);
  t("guia ignora palavras vazias (só «como» e «para»)", buscarNoGuia("como para").length === 0);
  // Ponto 2 da auditora: palavras curtas de app e flexões (o radical é o corte em 5 letras; palavra com menos de 4
  // letras não conta como termo, mas o detector de app a reconhece).
  for (const q of ["Como configuro a IA?", "Onde fica a tela de configurações?", "Como uso o app sem internet?", "Onde coloco a chave?", "Como faço backup?", "Quero configurar o aplicativo", "Como sincronizo os aparelhos?", "Onde está o botão de sincronização?"])
    t(`app detectado: «${q}»`, perguntaSobreApp(q));
  t("flexão: «configurar» e «configurações» têm o mesmo radical", buscarNoGuia("Como configurar a chave da IA?").length > 0 && buscarNoGuia("Onde ficam as configurações da chave?").length > 0);
  t("flexão: «sincronizo» acha a seção de sincronização", buscarNoGuia("Como sincronizo os aparelhos?").some((g) => /Sincroniza/i.test(g.origem)));
  t("plural: «backups» acha o mesmo que «backup»", JSON.stringify(buscarNoGuia("Como faço backups dos dados?").map((g) => g.origem)) === JSON.stringify(buscarNoGuia("Como faço backup dos dados?").map((g) => g.origem)));
  t("«tela» sozinha é termo de app", perguntaSobreApp("tela") && perguntaSobreApp("IA"));
  t("palavra de direito com radical de app não é app («telefone», «chaveiro»)", !perguntaSobreApp("O telefone do chaveiro") );
}

// ---- C10: dedupe por barreira -------------------------------------------------------------------
{
  const CURTA = "FONTE CURTA SINTÉTICA. A pretensão de reparação civil prescreve em três anos. O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes.";
  const joao = { conceito: "Dano in re ipsa", tipo: "aplicacao", frente: "João teve o nome inscrito indevidamente em cadastro de inadimplentes. Ele precisa provar o prejuízo para ser indenizado?", verso: "Não: o dano moral dispensa prova do prejuízo na inscrição indevida.", trecho: "O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes" };
  const maria = { conceito: "dano in re ipsa", tipo: "aplicacao", frente: "Maria foi negativada por engano. Precisa provar prejuízo?", verso: "Não, o dano moral dispensa prova.", trecho: "O dano moral dispensa prova do prejuízo" };
  const salvo = { frente: joao.frente, verso: joao.verso, trecho: joao.trecho };
  const A = conferirFlashcards([joao, maria], CURTA, 6, {});
  const B = conferirFlashcards([joao, maria], CURTA, 6, { existentes: [salvo] });
  const C = conferirFlashcards([joao, maria], CURTA, 6, { existentes: [{ ...salvo, conceito: joao.conceito }] });
  t("dedupe A: aceita o João", A.aceitos.some((c) => c.frente.startsWith("João")));
  t("dedupe B: descarta os dois (Maria barrada pelo João descartado)", B.aceitos.length === 0);
  t("dedupe C: descarta os dois", C.aceitos.length === 0);
}

// ---- C9: origem do chat -----------------------------------------------------------------------
{
  const res = Array.from({ length: 8 }, (_, i) => ({ tipo: "material", titulo: "T".repeat(150), fonteId: "d" + i, pagina: i + 1, trecho: "texto secreto " + i, origem: "x" }));
  const o = origemDaResposta({ res });
  t("origem material", o.modo === "material");
  t("origem: até 5 fontes", o.fontes.length === MAX_FONTES_ORIGEM);
  t("origem: título até 100", o.fontes.every((f) => f.titulo.length <= MAX_TITULO_ORIGEM));
  t("origem: texto dos trechos não é gravado", !JSON.stringify(o).includes("texto secreto"));
  t("origem geral quando a resposta é só conhecimento geral", origemDaResposta({ res, soGeral: true }).modo === "geral");
  // Auditoria R2 (L-N4): a resposta com busca na web volta reaberta como web, com os links (só https).
  const ow = origemDaResposta({ res, web: [{ titulo: "Planalto", uri: "https://www.planalto.gov.br/x" }, { titulo: "ruim", uri: "javascript:alert(1)" }] });
  t("origem web: modo web e só o link https", ow.modo === "web" && ow.web.length === 1 && ow.web[0].uri.startsWith("https://"));
  t("origem web sobrevive ao saneamento (disco/nuvem)", origemValida(JSON.parse(JSON.stringify(ow))).web.length === 1 && origemValida({ modo: "web", fontes: [], web: [{ titulo: "x", uri: "http://inseguro" }] }).web.length === 0);
  t("sem web, nada muda (sem a chave web)", !("web" in origemDaResposta({ res })));
  t("origem geral sem trechos", origemDaResposta({ res: [] }).modo === "geral");
  t("origem esclarecimento sem fontes", (() => { const e = origemDaResposta({ res, esclarecimento: true }); return e.modo === "esclarecimento" && !e.fontes.length; })());
  t("origemValida recusa lixo", origemValida(null) === null && origemValida({ modo: "x" }) === null && origemValida("material") === null);
  // Ponto 1 da auditora: registro sem `tipo` (ou de outra versão) não quebra e é tratado como fonte sem rótulo.
  const semTipo = origemValida({ modo: "material", fontes: [{ titulo: "Apostila", fonteId: "d1", pagina: 3 }] });
  t("origem sem tipo é aceita (tipo vazio)", semTipo && semTipo.fontes[0].tipo === "" && semTipo.fontes[0].fonteId === "d1");
  t("origem com fonte malformada não quebra e é saneada", (() => { const f = origemValida({ modo: "geral", fontes: [{ titulo: 42, fonteId: {}, pagina: "x", tipo: 7 }] }).fontes[0]; return f.titulo === "42" && f.fonteId === null && f.pagina === null && f.tipo === ""; })());
  t("origemValida apara fontes vindas de fora", origemValida({ modo: "material", fontes: [...res, 5, null] }).fontes.length === MAX_FONTES_ORIGEM);
}

// ---- C12: nome do arquivo não vai à IA ---------------------------------------------------------
{
  const escopo = {
    fonte: { fontes: ["sumulas.csv", "Apostila de Civil"] },
    _escolhidos: [
      { fonte: { id: "a1", tipo: "arquivo", titulo: "sumulas.csv" }, texto: "Súmula 1. Texto sintético da súmula." },
      { fonte: { id: "a2", tipo: "arquivo", titulo: "Apostila de Civil" }, texto: "Capítulo 1. Texto sintético." },
      { fonte: { id: "doc9", tipo: "material", titulo: "Material salvo" }, texto: "Outro trecho." },
    ],
  };
  const r = consolidarMultiParaQuestoes(escopo, { limite: 24000 });
  t("C12: pedido usa «Arquivo N»", /\[Fonte: Arquivo 1\]/.test(r.texto) && /\[Fonte: Arquivo 2\]/.test(r.texto));
  t("C12: nome do arquivo não vai no pedido", !/sumulas\.csv|Apostila de Civil/.test(r.texto));
  t("C12: material salvo continua com o título", /\[Fonte: Material salvo\]/.test(r.texto));
  t("C12: nomes reais preservados para a tela", r.fontesTotal === 2 && r.fontesFora.length === 0);
}

// ---- C13: citação em lista (achado da IA real, P1 citou «[1, 2]») -------------------------------------
{
  const geral = (principal, n = 6) => respostaSoDeConhecimentoGeral(`${principal}\n\n[complemento] Acréscimo da IA.`, n);
  t("C13: «[1, 2]» é citação válida", !geral("O juiz reduz a penalidade [1, 2]."));
  t("C13: «[1,2]» é citação válida", !geral("O juiz reduz a penalidade [1,2]."));
  t("C13: «[1; 3]» é citação válida", !geral("O juiz reduz a penalidade [1; 3]."));
  t("C13: «[1]» continua válida", !geral("O juiz reduz a penalidade [1]."));
  t("C13: «[99]» fora da faixa não conta", geral("O juiz reduz a penalidade [99]."));
  t("C13: lista toda fora da faixa não conta", geral("O juiz reduz a penalidade [7, 8].", 6));
  t("C13: lista com um número válido conta", !geral("O juiz reduz a penalidade [9, 2].", 6));
  t("C13: «[art. 1]» não é citação", geral("Veja o [art. 1] do código."));
  t("C13: texto livre entre colchetes não é citação", geral("Veja [1 e 2] e [nota]."));
  t("C13: citação só no complemento não conta", respostaSoDeConhecimentoGeral("Regra geral.\n\n[complemento] Ver [1, 2].", 6));
  t("C13: números extraídos da lista", JSON.stringify(numerosCitados("a [1, 2] b [3;4] c [5]")) === "[1,2,3,4,5]");
}

console.log(`${ok} OK / ${falhas} falha(s)`);
if (falhas) process.exit(1);

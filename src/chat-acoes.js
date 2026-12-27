// Executor de comandos do chat-assistente. Recebe a intenção interpretada pela IA
// (ver interpretarComando em ia-provider.js) e executa a ação no store — SEMPRE após
// o usuário CONFIRMAR no chat (princípio: o assistente propõe, não executa sozinho).
// Cada função devolve uma frase de resultado (ou lança Error com mensagem amigável).
import { avisoTroca, limiteChecagem } from "./questoes-conferencia.js";
import * as crono from "./cronometro.js";
import { abrirMapaCompleto } from "./mapa-mental.js";
import { rotuloDocumento } from "./estrutura.js";
import { montarEscopoMulti, ORCAMENTO_RESUMO, trechosDaFonte, termosDoFoco, pontuar } from "./fontes-multi.js";
import { toast } from "./ui.js";
import { avaliarGeracao } from "./flashcards-fonte.js";
import { textoGravado } from "./fc-decisao.js";
import { NIVEIS_DIFICULDADE, normalizarDificuldade } from "./niveis.js";
// Quantidade máxima por pedido no chat (Onda 2): o app completa sozinho o que o filtro derrubar, em rodadas;
// o teto só evita espera absurda. Antes era 20.
const QTD_MAX_CHAT = 60;

// Telas que o chat sabe abrir. Tem de bater com o `ROTAS` do `main.js`: faltavam cinco telas
// que existem (Simulados, Mapas mentais, Revisões, o Guia e o "Por onde começar"), então pedir
// "abre os simulados" ao Mentor respondia "qual tela você quer abrir?".
// A lista é duplicada aqui de propósito: importar de `main.js` fecharia um ciclo de módulos
// (main → chat → chat-acoes → main). Quem impede a divergência é `dev/teste-rotas-chat.mjs`,
// que compara os dois arquivos e falha quando uma rota nova não chega aqui.
const NOME_TELA = {
  hoje: "Hoje", planejamento: "Planejamento", diagnostico: "Acompanhamento", mentor: "Mentor IA",
  edital: "Edital", documentos: "Materiais", leiseca: "Lei Seca", jurisprudencia: "Jurisprudência",
  resumos: "Caderno", mapas: "Mapas mentais", gravacoes: "Aulas gravadas",
  pratica: "Questões", "pratica-ce": "Questões C/E", correcao: "Escrita", simulados: "Simulados",
  revisoes: "Revisões", flashcards: "Flashcards", revtopico: "Revisão de Tópicos", erros: "Caderno de Erros",
  config: "Configurações", ajuda: "Guia do sistema", comecar: "Por onde começar",
};
const ROTAS_VALIDAS = new Set(Object.keys(NOME_TELA));
const FASE_NOME = { E: "Estudo", A: "Prática", R: "Revisão" };

function clampInt(v, min, max, pad) {
  const n = parseInt(v, 10);
  if (isNaN(n)) return pad;
  return Math.max(min, Math.min(max, n));
}
const NIVEL = Object.fromEntries(NIVEIS_DIFICULDADE.map(({ v, rot }) => [v, rot]));
const dif = normalizarDificuldade;
function topicoId(store, nome) {
  if (!nome) return null;
  const t = store.acharTopicoPorNome(nome);
  return t ? t.id : null;
}
// A busca do store exige a FRASE INTEIRA e literal: "controle de constitucionalidade" nao casa
// com um material que escreve "controle concentrado de constitucionalidade", e o app dizia nao
// ter material — tendo. Aqui a comparacao e por PALAVRAS, sem acento: o assunto vira palavras
// significativas e vale o material que contiver quase todas. Exigir a maioria (e no minimo
// duas, quando ha mais de duas) evita casar por acaso: "improbidade administrativa" nao pega
// um material de Direito Administrativo so pela palavra "administrativa".
function normalizarTexto(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}
const PALAVRAS_VAZIAS = new Set(["de","da","do","das","dos","no","na","nos","nas","em","sobre","para","com","por","um","uma","os","as"]);
function palavrasDoAssunto(alvo) {
  return [...new Set(normalizarTexto(alvo).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !PALAVRAS_VAZIAS.has(w)))];
}
function docPorAssunto(store, alvo) {
  const chaves = palavrasDoAssunto(alvo);
  if (!chaves.length) return null;
  const minimo = chaves.length <= 2 ? chaves.length : Math.max(2, Math.ceil(chaves.length * 0.6));
  let melhor = null;
  let melhorAchadas = 0;
  for (const d of store.get().documentos || []) {
    const txt = normalizarTexto(`${d.titulo} 
 ${d.texto || ""}`);
    const achadas = chaves.reduce((n, k) => n + (txt.includes(k) ? 1 : 0), 0);
    if (achadas > melhorAchadas) { melhorAchadas = achadas; melhor = d; }
  }
  return melhorAchadas >= minimo ? melhor : null;
}
function resumoPorAssunto(store, alvo) {
  const chaves = palavrasDoAssunto(alvo);
  if (!chaves.length) return null;
  const minimo = chaves.length <= 2 ? chaves.length : Math.max(2, Math.ceil(chaves.length * 0.6));
  return (store.get().resumos || []).find((r) => {
    const txt = normalizarTexto(`${r.titulo} 
 ${r.conteudo || String(r.conteudoHTML || "").replace(/<[^>]+>/g, " ")}`);
    return chaves.reduce((n, k) => n + (txt.includes(k) ? 1 : 0), 0) >= minimo;
  }) || null;
}

function docDe(store, alvo, origem) {
  // material por nome; se origem=topico, acha um material vinculado ao tópico
  let doc = (store.buscarDocumentos(alvo) || [])[0] || null;
  if (!doc && origem !== "material") {
    const t = store.acharTopicoPorNome(alvo);
    if (t) doc = (store.get().documentos || []).find((d) => (d.topicoIds || []).includes(t.id) || d.topicoId === t.id) || null;
  }
  if (!doc) doc = docPorAssunto(store, alvo); // subtema DENTRO de um material
  return doc;
}
function resumoDe(store, alvo) {
  const low = (alvo || "").toLowerCase();
  if (!low) return null;
  return (store.get().resumos || []).find((r) => (r.titulo || "").toLowerCase().includes(low))
    || resumoPorAssunto(store, alvo)
    || null;
}

// Acha um dispositivo de Lei Seca/Jurisprudência pela referência (ex.: "art 37 CF", "Súmula 473").
function normRef(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, ""); }
function indicacaoDe(store, alvo, tipo) {
  const alvoN = normRef(alvo);
  if (!alvoN) return null;
  const inds = store.get().indicacoes.filter((i) => i.tipo === tipo && !i.metaLeitura && !i.revogado && (i.texto || "").trim());
  return inds.find((i) => { const r = normRef(i.referencia); return r.includes(alvoN) || alvoN.includes(r); }) || null;
}

// Gera QUESTÕES num lote, com UMA decisão (se sair menos que o pedido, a janela pergunta antes de
// gravar). `fn` gera; devolve { n, lote, nota }: nota diz a falta, a troca automática da IA e o limite da checagem.
async function questoesComLote(store, { n, ce, dificuldade, rot, aninhado = false }, fn) {
  if (!aninhado) await store.esperarVezDeGerar(rot); // dentro do lote dos anexos, a vez já é dele
  const lote = store.iniciarLoteGeracao(rot);
  try {
    const itens = await store.gerarQuestoesDecidindo({ pedidos: n, formato: ce ? "ce" : "mc", dificuldade, origem: { chat: true } }, fn);
    const reg = store.registroGeracao(lote);
    const troca = avisoTroca(reg);
    const revisada = !!(reg && reg.revisaoIA && reg.revisaoIA.executada);
    return { n: itens.length, lote, nota: `${itens.length < n ? ` Você pediu ${n}.` : ""}${troca ? " " + troca : ""}${itens.length ? " " + limiteChecagem(true, revisada) : ""}` };
  } finally {
    store.encerrarLoteGeracao();
  }
}

// Frente 72 (ensaio de uso real): «crie flashcards do art. 144 do CPC» era recusado («importe o dispositivo») com o
// artigo DENTRO do PDF que a pessoa importou. Sem o dispositivo na Lei Seca, procura o artigo nos materiais e gera
// a partir dos trechos que o citam (até ~20 mil caracteres, em volta de cada menção).
// Auditoria F70–F72 (M4): «art. 144 do CC» trazia o art. 144 do CPC (o documento com mais menções). Com a lei citada
// no pedido, sai o que é claramente de OUTRA lei (o título do material, ou a lei escrita logo depois do artigo) e,
// entre os que sobram, vale primeiro o que confirma a lei pedida. Sem lei citada, segue o documento com mais menções.
const LEIS_CITADAS = [
  ["CPP", /\bCPP\b|C[óo]digo de Processo Penal|Process(?:o|ual) Penal/i],
  ["CPC", /\bCPC\b|C[óo]digo de Processo Civil|Process(?:o|ual) Civil/i],
  ["CC", /\bCC\b|C[óo]digo Civil|Direito Civil/i],
  ["CP", /\bCP\b|C[óo]digo Penal|Direito Penal/i],
  ["CF", /\bCF\b|\bCRFB\b|Constitui[çc][ãa]o Federal|Constitui[çc][ãa]o da Rep[úu]blica|Direito Constitucional/i],
  ["CLT", /\bCLT\b|Consolida[çc][ãa]o das Leis do Trabalho/i],
  ["CDC", /\bCDC\b|Defesa do Consumidor/i],
  ["CTN", /\bCTN\b|C[óo]digo Tribut[áa]rio/i],
  ["ECA", /\bECA\b|Estatuto da Crian[çc]a/i],
];
export function leiCitada(alvo) {
  const a = String(alvo || "");
  const n = a.match(/\blei\s*(?:complementar\s*)?(?:n[º°o.]*\s*)?(\d[\d.]*)(?:\/\d+)?/i);
  if (n) { const num = n[1].replace(/\./g, ""); return { sigla: `Lei ${num}`, re: new RegExp(`lei\\s*(?:complementar\\s*)?(?:n[º°o.]*\\s*)?${num.replace(/(\d)(?=(\d{3})+$)/g, "$1\\.?")}(?!\\d)`, "i") }; }
  for (const [sigla, re] of LEIS_CITADAS) if (re.test(a)) return { sigla, re };
  return null;
}
// Outra lei (não a pedida) citada no texto: as siglas da lista e «Lei nº N» com outro número.
function outraLei(texto, lei) {
  if (LEIS_CITADAS.some(([sg, re]) => sg !== lei.sigla && re.test(texto) && !lei.re.test(texto))) return true;
  const n = texto.match(/\blei\s*(?:complementar\s*)?(?:n[º°o.]*\s*)?\d[\d.]*/i);
  return !!n && !lei.re.test(n[0]);
}
export function trechoDoDispositivo(store, alvo) {
  const m = String(alvo || "").match(/art(?:igo)?\.?\s*(\d{1,3}\.\d{3}(?!\d)|\d+)/i) || String(alvo || "").match(/s[uú]mula\s*(?:vinculante\s*)?(\d+)/i);
  if (!m) return null;
  const num = m[1].replace(/\D/g, "").replace(/\B(?=(\d{3})+$)/g, "\\.?"), ehSumula = /s[uú]mula/i.test(m[0]);
  const re = ehSumula ? new RegExp(`s[uú]mula\\s*(?:vinculante\\s*)?(?:n[º°o.]*\\s*)?${num}(?!\\d)`, "gi") : new RegExp(`art(?:igo)?\\.?\\s*${num}(?!\\d)`, "gi");
  const lei = ehSumula ? null : leiCitada(alvo);
  let melhor = null;
  for (const d of store.get().documentos || []) {
    const t = String(d.texto || ""); if (!t) continue;
    const titulo = String(d.titulo || "");
    const tituloDaLei = !!lei && lei.re.test(titulo);
    if (lei && !tituloDaLei && outraLei(titulo, lei)) continue; // material de outra lei pelo título
    const pos = []; let conf = tituloDaLei ? 1000 : 0, x; re.lastIndex = 0;
    while ((x = re.exec(t)) && pos.length < 200) {
      if (lei) {
        const depois = t.slice(x.index + x[0].length, x.index + x[0].length + 50);
        if (lei.re.test(depois)) conf++;
        else if (outraLei(depois, lei)) continue; // «art. 144 do CPC» num pedido do CC
      }
      pos.push(x.index);
    }
    const nota = conf * 1000 + pos.length;
    if (pos.length && (!melhor || nota > melhor.nota)) melhor = { d, t, pos, nota };
  }
  if (!melhor) return null;
  const JAN = 2500, TETO = 20000, faixas = [];
  for (const i of melhor.pos) {
    const ini = Math.max(0, i - 600), fim = Math.min(melhor.t.length, i + JAN);
    const u = faixas[faixas.length - 1];
    if (u && ini <= u[1]) u[1] = Math.max(u[1], fim); else faixas.push([ini, fim]);
  }
  let texto = "";
  for (const [a, b] of faixas) { if (texto.length >= TETO) break; texto += (texto ? "\n\n[…]\n\n" : "") + melhor.t.slice(a, b); }
  return { docId: melhor.d.id, titulo: melhor.d.titulo, mencoes: melhor.pos.length, textoOverride: texto.slice(0, TETO) };
}

async function gerar(store, p, tipo) {
  // tipo: "fc" | "mc" | "ce"
  const n = clampInt(p.n, 1, QTD_MAX_CHAT, tipo === "fc" ? 6 : 5);
  const d = dif(p.dificuldade);
  // origem lei/juris → gera a partir de UM dispositivo (artigo/súmula) pela referência.
  if (p.origem === "lei" || p.origem === "juris") {
    const ind = indicacaoDe(store, p.alvo, p.origem === "juris" ? "juris" : "lei");
    const noMat = !ind ? trechoDoDispositivo(store, p.alvo) : null;
    if (noMat) {
      const bloco = { textoOverride: noMat.textoOverride };
      let itens;
      if (tipo === "fc") itens = await store.gerarFlashcardsDeDoc(noMat.docId, n, d, bloco);
      else if (tipo === "ce") itens = await store.gerarQuestoesCEDeDoc(noMat.docId, n, d, bloco);
      else itens = await store.gerarQuestoesDeDoc(noMat.docId, n, d, bloco);
      return Array.isArray(itens) ? itens.length : 0;
    }
    if (!ind) throw new Error(`Não encontrei "${p.alvo || "?"}" na ${p.origem === "juris" ? "Jurisprudência" : "Lei Seca"}. Adicione o dispositivo (com o texto) e tente de novo.`);
    let itens;
    if (tipo === "fc") itens = store.iaDisponivel() ? await store.gerarFlashcardsIADeIndicacao(ind.id, n, d) : [store.gerarFlashcardDeIndicacao(ind.id)].filter(Boolean);
    else itens = await store.gerarQuestoesDeIndicacao(ind.id, n, d, tipo === "ce" ? "ce" : "mc");
    return Array.isArray(itens) ? itens.length : 0;
  }
  const r = p.origem === "resumo" ? resumoDe(store, p.alvo) : null;
  const doc = p.origem === "resumo" ? null : docDe(store, p.alvo, p.origem);
  if (!doc && !r) {
    throw new Error(`Não encontrei material nem resumo sobre "${p.alvo || "?"}". Importe o material desse assunto (ou peça a partir de um resumo) e tente de novo.`);
  }
  let itens;
  if (tipo === "fc") itens = r ? await store.gerarFlashcardsDeResumo(r.id, n, d) : await store.gerarFlashcardsDeDoc(doc.id, n, d);
  else if (tipo === "ce") {
    if (!doc) throw new Error("Questões Certo/Errado só posso gerar a partir de um material (não de resumo). Indique o material.");
    itens = await store.gerarQuestoesCEDeDoc(doc.id, n, d);
  } else itens = r ? await store.gerarQuestoesDeResumo(r.id, n, d) : await store.gerarQuestoesDeDoc(doc.id, n, d);
  return Array.isArray(itens) ? itens.length : 0;
}

// Por que a ação NÃO pode ser executada — consultado ANTES de propor ao usuário. O app só monta
// questões e flashcards a partir do conteúdo DELE (material, resumo, dispositivo de lei/juris),
// de propósito: é o que impede a IA de inventar. Só que essa recusa chegava depois do
// "Confirmar", como se fosse um erro; agora chega como resposta, com o caminho para resolver.
// Devolve null quando pode seguir.
export function motivoParaNaoExecutar(store, acao, params = {}) {
  const p = params || {};
  if (acao !== "criar_questoes" && acao !== "criar_flashcards") return null;
  if (p.origem === "lei" || p.origem === "juris") {
    const ehJuris = p.origem === "juris";
    if (indicacaoDe(store, p.alvo, ehJuris ? "juris" : "lei")) return null;
    if (trechoDoDispositivo(store, p.alvo)) return null; // está num material: gera dos trechos que o citam
    return `Não encontrei "${p.alvo || "?"}" na ${ehJuris ? "Jurisprudência" : "Lei Seca"} nem nos seus materiais. Importe o dispositivo com o texto (ou o material que o traz) e eu gero na hora.`;
  }
  // v0.25: pedido sem assunto («crie questões») pede o assunto, em vez de «Não achei "?"».
  if (!String(p.alvo || "").trim()) {
    const ex = acao === "criar_questoes" ? "crie 5 questões de Prescrição" : "crie 5 flashcards de Prescrição";
    return `De qual assunto? Diga o tópico, o material ou o artigo, por exemplo “${ex}”. Ou anexe um arquivo pelo clipe e peça a partir dele.`;
  }
  const temDoc = !!docDe(store, p.alvo, p.origem);
  const temResumo = !!resumoDe(store, p.alvo);
  const oQue = acao === "criar_questoes" ? "questões" : "flashcards";
  if (!temDoc && !temResumo) {
    // Nenhum casamento CONFIANTE. Isso nao prova que o assunto nao esta nos seus materiais: pode
    // ser um subtema que a comparacao por palavras nao pegou. Por isso a resposta nao e um muro
    // — ela mostra o que existe, para voce apontar a fonte numa frase, sem precisar procurar.
    const nomes = [
      ...(store.get().documentos || []).map((d) => rotuloDocumento(store.get(), d)),
      ...(store.get().resumos || []).map((r) => r.titulo),
    ].filter(Boolean).slice(0, 6);
    const lista = nomes.length
      ? ` Se esse assunto estiver dentro de algum destes, é só me dizer qual: ${nomes.map((n) => `“${n}”`).join(", ")}.`
      : "";
    // Onda 6 (princípio 3): o material é base, não teto. Sem material, a saída é a IA montar com o conhecimento
    // jurídico dela (identificado), não um «só monto a partir do seu conteúdo».
    const semFonte = podeOferecerSemFonte(acao, p)
      ? " Posso montar agora com o conhecimento jurídico da IA, marcado como conhecimento geral (botão abaixo)."
      : " Importe o material em Materiais e eu faço na hora.";
    return `Não achei "${p.alvo || "?"}" nos seus materiais.${semFonte}${lista ? lista.replace(" Se esse", " Ou, se esse") : ""}`;
  }
  if (acao === "criar_questoes" && p.formato === "ce" && !temDoc) {
    return `Certo/Errado eu só consigo gerar a partir de um material, não de resumo. Importe o material de "${p.alvo || "?"}" ou peça em múltipla escolha.`;
  }
  return null;
}

// A saída "sem fonte" só faz sentido para questão de múltipla escolha sobre um ASSUNTO. Para
// lei/jurisprudência não: ali o valor é a letra exata do dispositivo, e é justamente o que o
// modelo não pode inventar — sem o texto importado, não há caminho seguro.
export function podeOferecerSemFonte(acao, params = {}) {
  if (acao !== "criar_questoes") return false;
  if (params.origem === "lei" || params.origem === "juris") return false;
  // Certo/Errado ENTRA. Eu havia bloqueado alegando que "depende de recortar a letra do
  // material" — não depende: "A autoexecutoriedade permite executar sem autorização judicial"
  // é um C/E conceitual perfeitamente possível. A razão real era que eu só tinha escrito o
  // gerador de múltipla escolha. Escrito o de C/E, o bloqueio caiu.
  return !!(params.alvo || "").trim();
}

// Executa a ação. Retorna uma frase de resultado.
// Fecha uma geração de flashcards feita em espera (store.adiarFlashcards), com a MESMA avaliação
// das outras telas (flashcards-fonte.js › avaliarGeracao): quantidade e, no pedido difícil, só os
// cartões que de fato são difíceis. Se rendeu menos, NADA é gravado: lança FONTE_CURTA com o
// plano e `gravar(escolha)` para o chat oferecer as escolhas dentro da conversa.
function concluirFlashcards(store, app, adiado, n, rot, sufixo, extra = "", dificuldade = "medio", origem = {}) {
  const gravarLista = (lista) => {
    const lote = store.iniciarLoteGeracao(rot);
    try {
      store.gravarFlashcardsAdiados(lista);
    } finally {
      store.encerrarLoteGeracao();
    }
    if (lista.length) app.navigate("flashcards", { lote, loteRotulo: rot });
    return lista.length;
  };
  const usouIA = adiado.conferencias.length > 0 || !!adiado.falha;
  if (!usouIA) {
    const k = gravarLista(adiado.cards.slice(0, n));
    return `Criei ${k} ${k === 1 ? "flashcard" : "flashcards"} ${sufixo}.${extra}`;
  }
  const plano = avaliarGeracao(adiado, n, dificuldade);
  if (plano.ok) {
    const k = gravarLista(plano.paraCriar);
    return `Criei ${k} ${k === 1 ? "flashcard" : "flashcards"} ${sufixo}.${extra}`;
  }
  const gravar = (escolha) => {
    const k = gravarLista(escolha === "misto" ? plano.misto : plano.paraCriar);
    return textoGravado(plano, escolha, k) + extra;
  };
  throw Object.assign(new Error("FONTE_CURTA"), { code: "FONTE_CURTA", fonteCurta: { plano, origem: { ...origem, semRepetir: true }, gravar } });
}

// De onde saíram os flashcards de um pedido do chat (para «Acrescentar fontes» somar a ela).
function origemDoPedido(store, p) {
  if (p.origem === "lei" || p.origem === "juris") return { preSel: [] };
  const r = p.origem === "resumo" ? resumoDe(store, p.alvo) : null;
  const doc = r ? null : docDe(store, p.alvo, p.origem);
  return { preSel: r ? ["res:" + r.id] : doc ? ["doc:" + doc.id] : [] };
}

export async function executarComando(store, app, acao, params = {}) {
  const p = params || {};
  switch (acao) {
    // Gerar pelo Mentor ABRE a tela do resultado (era só uma frase "veja em Flashcards" — no
    // celular o painel do chat cobre a tela inteira, então o resultado ficava escondido atrás).
    case "criar_flashcards": {
      // Gera SEM gravar; grava só se a fonte sustentou o pedido inteiro (senão pergunta).
      const n = clampInt(p.n, 1, QTD_MAX_CHAT, 6);
      const rot = `do pedido “${String(p.alvo || "Mentor").slice(0, 40)}”`;
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      let adiado;
      try {
        adiado = await store.adiarFlashcards(lote, () => gerar(store, p, "fc"));
      } finally {
        store.encerrarLoteGeracao();
      }
      return concluirFlashcards(store, app, adiado, n, rot, `(nível ${NIVEL[dif(p.dificuldade)]})`, "", dif(p.dificuldade), origemDoPedido(store, p));
    }
    case "criar_questoes": {
      const fmt = p.formato === "ce" ? "ce" : "mc";
      const rot = `do pedido “${String(p.alvo || "Mentor").slice(0, 40)}”`;
      const { n: q, lote, nota } = await questoesComLote(store, { n: clampInt(p.n, 1, QTD_MAX_CHAT, 5), ce: fmt === "ce", dificuldade: dif(p.dificuldade), rot }, () => gerar(store, p, fmt));
      if (!q) throw new Error("O material não tem texto para gerar questões.");
      app.navigate(fmt === "ce" ? "pratica-ce" : "pratica", { lote, loteRotulo: rot });
      return `Criei ${q} ${q === 1 ? "questão" : "questões"} ${fmt === "ce" ? "Certo/Errado" : "de múltipla escolha"} (nível ${NIVEL[dif(p.dificuldade)]}).${nota}`;
    }
    // Gerar SEM material — só quando o usuário pediu de propósito, ciente de que não há fonte.
    case "criar_questoes_sem_fonte": {
      const assunto = String(p.alvo || p.assunto || "").trim();
      const rot = `sem fonte “${assunto.slice(0, 40)}”`;
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      let r;
      try {
        r = await store.gerarQuestoesSemFonte(assunto, clampInt(p.n, 1, QTD_MAX_CHAT, 5), dif(p.dificuldade), !!p.web, p.formato === "ce" ? "ce" : "mc");
      } finally {
        store.encerrarLoteGeracao();
      }
      const feitas = r.questoes.length;
      const ehCE = p.formato === "ce";
      if (feitas) app.navigate(ehCE ? "pratica-ce" : "pratica", { lote, loteRotulo: rot });
      if (!feitas) return `Não consegui montar questão nenhuma sobre "${assunto}" sem depender de número de artigo, prazo ou percentual. Com o material importado eu faço direito.`;
      // A conta aparece quando o filtro derrubou algo: melhor entregar menos e dizer, do que
      // completar o lote com o que foi barrado justamente por ser arriscado.
      const troca = avisoTroca(store.registroGeracao(lote));
      const sobra = (r.descartadas
        ? ` Descartei ${r.descartadas} que dependiam de número de artigo, prazo ou percentual.`
        : "") + (troca ? " " + troca : "") + " " + limiteChecagem(false);
      if (r.comWeb) {
        const nf = (r.fontesWeb || []).length;
        return `Criei ${feitas} ${feitas === 1 ? "questão" : "questões"} sobre "${assunto}" com busca na web${nf ? ` (${nf} ${nf === 1 ? "fonte consultada" : "fontes consultadas"})` : ""}.${sobra} Estão marcadas com o selo Fonte na web · confira. Página de internet não é texto oficial, vale conferir.`;
      }
      const oQue = ehCE ? (feitas === 1 ? "item Certo/Errado" : "itens Certo/Errado") : (feitas === 1 ? "questão" : "questões");
      return `Criei ${feitas} ${oQue} sobre "${assunto}": sem fonte, direto do meu conhecimento.${sobra} Cada ${ehCE ? "item está marcado" : "uma está marcada"} com o selo Sem fonte · confira: vale checar antes de virar memória.`;
    }
    case "criar_resumo": {
      const fontesOk = ["material", "flashcards", "erros", "lei", "juris"];
      const fonte = fontesOk.includes(p.origem) ? p.origem : "material";
      const tid = p.alvo && p.alvo !== "todos" ? topicoId(store, p.alvo) : null;
      const r = store.gerarResumoDe(fonte, tid || "todos");
      if (r && r.erro === "conteudo-pendente") {
        throw new Error(`O material “${r.titulo}” ainda não foi baixado neste aparelho. Abra-o em Materiais (ou clique em baixar conteúdo) e peça de novo.`);
      }
      if (!r) throw new Error("Não consegui montar o resumo (sem conteúdo suficiente da fonte indicada).");
      app.navigate("resumos");
      return `Resumo criado a partir de ${fonte}${tid ? ` do tópico "${p.alvo}"` : ""}.`;
    }
    // v0.25: pedido que cruza VÁRIOS materiais ou arquivos do computador. O chat não recebe anexos
    // nem junta fontes; quem faz isso é o Estúdio de geração («Várias fontes»), que abre aqui.
    case "gerar_varias_fontes": {
      const tipo = ["resumo", "questoes", "ce", "flashcards", "mapa"].includes(p.tipo) ? p.tipo : "resumo";
      const { abrirSeletorEscopo } = await import("./screens/seletor-escopo.js");
      abrirSeletorEscopo(app, { tipo, titulo: "Gerar com IA", varias: true, escolherTipo: true });
      return "Abri o Estúdio de geração em Várias fontes: marque os materiais ou anexe arquivos do computador, diga o foco e gere.";
    }
    case "criar_mapa_mental": {
      const tid = p.alvo ? topicoId(store, p.alvo) : null;
      if (!tid) throw new Error(`Diga de qual TÓPICO fazer o mapa (não encontrei "${p.alvo || "?"}").`);
      const m = await store.gerarMapaMentalDeTopico(tid);
      if (!m) throw new Error("Não consegui montar o mapa (sem conteúdo suficiente do tópico).");
      abrirMapaCompleto(store, app, m);
      return `Mapa mental do tópico "${p.alvo}" gerado e aberto.`;
    }
    case "adicionar_tarefa": {
      if (!p.titulo) throw new Error("Qual é o título da tarefa?");
      const dia = p.dia === null || p.dia === undefined ? null : clampInt(p.dia, 0, 6, null);
      let data = null;
      if (dia !== null) {
        const semana = store.semanaAtual();
        data = semana && semana[dia] ? semana[dia] : null;
      }
      store.addMissao({ titulo: p.titulo, topicoId: topicoId(store, p.topico), categoria: p.categoria || undefined, data, origem: "chat" });
      return `Tarefa adicionada: "${p.titulo}"${data ? ` (${data})` : " (solta)"}.`;
    }
    case "agendar_revisao": {
      const tid = topicoId(store, p.topico);
      if (!tid) throw new Error(`Não encontrei o tópico "${p.topico || "?"}".`);
      store.agendarRevisaoTopico(tid);
      return `Revisão do tópico "${p.topico}" agendada (curva 24h → 7d → ...).`;
    }
    case "registrar_sessao": {
      const fase = ["E", "A", "R"].includes(p.fase) ? p.fase : "E";
      const min = clampInt(p.minutos, 0, 600, 0);
      const tot = clampInt(p.total, 0, 9999, 0);
      let ac = clampInt(p.acertos, 0, 9999, 0);
      if (ac > tot) ac = tot;
      if (min < 1 && tot < 1 && !p.paginas) throw new Error("Quanto tempo (minutos) durou a sessão?");
      store.registrarSessao({
        fase, topicoId: topicoId(store, p.topico), tempoSeg: min * 60,
        paginas: clampInt(p.paginas, 0, 99999, 0), qAcertos: ac, qErros: Math.max(0, tot - ac),
      });
      return `Sessão registrada: ${min} min em ${FASE_NOME[fase]}${tot ? ` · ${ac}/${tot} questões` : ""}.`;
    }
    case "iniciar_cronometro": {
      const fase = ["E", "A", "R"].includes(p.fase) ? p.fase : "E";
      const tid = topicoId(store, p.topico);
      const t = tid ? store.get().topicos.find((x) => x.id === tid) : null;
      crono.vincular({ fase, topicoId: tid, faseNome: FASE_NOME[fase], topicoLabel: t ? t.nome : "", perfilId: store.perfilAtivoId() });
      if (p.minutos) crono.setTarget(clampInt(p.minutos, 1, 300, 25) * 60);
      crono.iniciar();
      app.navigate("hoje");
      return `Cronômetro iniciado${t ? ` para "${t.nome}"` : ""} em ${FASE_NOME[fase]}.`;
    }
    case "marcar_topico": {
      const t = store.acharTopicoPorNome(p.topico);
      if (!t) throw new Error(`Não encontrei o tópico "${p.topico || "?"}".`);
      const querConcluido = p.concluido !== false;
      if (!!t.concluido !== querConcluido) store.toggleTopicoConcluido(t.id);
      return `Tópico "${t.nome}" marcado como ${querConcluido ? "concluído ✓" : "não concluído"}.`;
    }
    case "definir_metas": {
      const patch = {};
      if (p.diariaMin != null) patch.metaDiariaMin = clampInt(p.diariaMin, 0, 1440, 0);
      if (p.semanalMin != null) patch.metaSemanalMin = clampInt(p.semanalMin, 0, 10080, 0);
      if (p.mensalMin != null) patch.metaMensalMin = clampInt(p.mensalMin, 0, 44640, 0);
      if (!Object.keys(patch).length) throw new Error("Qual meta? (diária, semanal ou mensal, em minutos)");
      store.setConfig(patch);
      const fmt = (m) => `${Math.floor(m / 60)}h${m % 60 ? (m % 60) + "min" : ""}`;
      return `Metas atualizadas: ${Object.entries(patch).map(([k, v]) => `${k.replace("meta", "").replace("Min", "")} ${fmt(v)}`).join(" · ")}.`;
    }
    case "definir_data_prova": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data || "")) throw new Error("Qual a data da prova? (ex.: 2026-09-15)");
      store.setConfig({ dataProva: p.data });
      return `Data da prova definida: ${p.data}.`;
    }
    case "adicionar_erro": {
      if (!p.descricao) throw new Error("Descreva o erro que você quer anotar.");
      const tid = topicoId(store, p.topico);
      const t = tid ? store.get().topicos.find((x) => x.id === tid) : null;
      store.addErroManual({ descricao: p.descricao, correto: p.correto || "", topicoId: tid, disciplinaId: t ? t.disciplinaId : null });
      return `Erro anotado no Caderno de Erros.`;
    }
    case "abrir": {
      const tela = ROTAS_VALIDAS.has(p.tela) ? p.tela : null;
      if (!tela) throw new Error("Qual tela você quer abrir?");
      app.navigate(tela);
      return `Abrindo ${NOME_TELA[tela] || tela}.`;
    }
    case "analisar_progresso": {
      // Fase 2: o usuário JÁ pediu a análise — executa (a tela auto-dispara via autoAnalisar).
      app.navigate("mentor", { autoAnalisar: true });
      return `Analisando seu progresso agora: o plano aparece na tela do Mentor em instantes.`;
    }
    case "criar_lembrete": {
      const texto = (p.texto || "").trim();
      if (!texto) throw new Error("O que você quer lembrar?");
      const data = /^\d{4}-\d{2}-\d{2}$/.test(p.data || "") ? p.data : null;
      store.addLembrete(texto, data);
      return `Lembrete criado${data ? ` para ${data}` : ""}: "${texto}".`;
    }
    case "criar_meta_leitura": {
      const juris = p.tipo === "juris";
      const ref = (p.referencia || "").trim();
      if (!ref) throw new Error("O que você quer ler? (ex.: 'ler art. 1º a 20 da CF')");
      store.criarMetaLeitura({ tipo: juris ? "juris" : "lei", referencia: ref });
      return `Meta de leitura criada na ${juris ? "Jurisprudência" : "Lei Seca"}: "${ref}". Virou tarefa no Planejamento.`;
    }
    case "estudar_letra":
    case "treinar_letra": { // treinar_letra = alias legado (a antiga aba Treinar virou Estudar)
      const juris = p.dominio === "juris";
      app.navigate(juris ? "jurisprudencia" : "leiseca", { aba: "estudar" });
      return `Abrindo o Estudar da ${juris ? "Jurisprudência" : "Lei Seca"} (Certo/Errado, completar a letra, revisar, refazer erros${juris ? ", súmula-duelo" : ""}).`;
    }
    case "ler_letra":
    case "raiox_letra": { // raiox_letra = alias legado (o Raio-X virou a incidência inline na aba Ler)
      const juris = p.dominio === "juris";
      app.navigate(juris ? "jurisprudencia" : "leiseca", { aba: "ler" });
      return `Abrindo a aba Ler da ${juris ? "Jurisprudência" : "Lei Seca"} (a letra, com a incidência do que mais cai).`;
    }
    default:
      throw new Error("Não entendi a ação solicitada.");
  }
}

// v0.25: GERAR A PARTIR DOS ARQUIVOS ANEXADOS NO CHAT. Reaproveita o caminho do Estúdio de
// geração («Várias fontes»): os anexos já chegam lidos por leitura-fontes.js (mesmos formatos e
// avisos de leitura) e viram um escopo de montarEscopoMulti; os geradores são os mesmos do
// Estúdio. O assunto pedido vira o FOCO: nas questões/flashcards/mapa ele escolhe os trechos;
// no resumo o arquivo vai inteiro e o foco só orienta. Foco que nenhum anexo menciona não
// derruba o pedido: gera do arquivo todo e diz isso.
export const ACOES_COM_ANEXOS = new Set(["criar_flashcards", "criar_questoes", "criar_resumo", "criar_mapa_mental"]);
const GENERICO = /^(anexos?|arquivos?|o arquivo|os arquivos|este arquivo|esse arquivo|isso|isto|tudo|todos?|documentos?|pdfs?)$/i;
// O assunto pedido aparece em algum anexo? Consultado ANTES de propor: pedir «questões sobre
// licitações» com uma apostila de prescrição anexada não pode virar questões de prescrição.
export function focoDoPedido(params, arquivos) {
  const nomes = Object.values(arquivos || {}).map((a) => String(a.nome || "").toLowerCase());
  const foco = String((params || {}).alvo || (params || {}).foco || "").trim();
  if (!foco || GENERICO.test(foco) || nomes.some((n) => n.includes(foco.toLowerCase()))) return "";
  return foco;
}
// Um anexo «fala do assunto» quando contém a MAIORIA dos termos dele (todos, se forem até dois),
// pela mesma raiz que a seleção de trechos usa. Uma palavra só não basta: «Direito Agrário» não
// pode casar com uma apostila de prescrição só porque ela diz «direito».
export async function anexosFalamDe(store, foco, arquivos) {
  const termos = termosDoFoco(foco);
  if (!termos.length) return true;
  const minimo = termos.length <= 2 ? termos.length : Math.ceil(termos.length * 0.6);
  for (const [id, a] of Object.entries(arquivos || {})) {
    const trechos = await trechosDaFonte(store, { id: "arq:" + id, tipo: "arquivo", titulo: a.nome }, arquivos);
    const texto = trechos.map((t) => t.texto).join(" ");
    const achados = termos.filter((w) => pontuar(texto, [w]) > 0).length;
    if (achados >= minimo) return true;
  }
  return false;
}
// Texto da proposta montado pelo app (não pela IA) quando a fonte são os anexos: a IA às vezes
// escrevia «Vou criar 5 questões. Por favor, informe o tópico» ao lado do botão Confirmar.
export function resumoPropostaAnexos(acao, params, arquivos) {
  const p = params || {};
  const foco = focoDoPedido(p, arquivos);
  const sobre = foco ? ` sobre “${foco}”` : "";
  const n = clampInt(p.n, 1, QTD_MAX_CHAT, acao === "criar_flashcards" ? 6 : 5);
  const nivel = NIVEL[dif(p.dificuldade)];
  if (acao === "criar_resumo") return `Criar um resumo dos anexos${foco ? `, com ênfase em “${foco}”` : ""}, salvo como página do Caderno.`;
  if (acao === "criar_mapa_mental") return `Criar um mapa mental dos anexos${sobre}.`;
  if (acao === "criar_flashcards") return `Criar ${n} ${n === 1 ? "flashcard" : "flashcards"} (nível ${nivel})${sobre} a partir dos anexos.`;
  const ce = p.formato === "ce";
  return `Criar ${n} ${ce ? (n === 1 ? "item Certo/Errado" : "itens Certo/Errado") : n === 1 ? "questão de múltipla escolha" : "questões de múltipla escolha"} (nível ${nivel})${sobre} a partir dos anexos.`;
}
export async function executarComAnexos(store, app, acao, params, arquivos) {
  const p = params || {};
  const ids = Object.keys(arquivos || {}).map((id) => "arq:" + id);
  if (!ids.length) throw new Error("Não há arquivo anexado nesta conversa.");
  const nomes = Object.values(arquivos).map((a) => a.nome);
  const foco = focoDoPedido(p, arquivos);
  const resumo = acao === "criar_resumo";
  const escopo = await montarEscopoMulti(store, ids, { foco, arquivos, orcamento: resumo ? ORCAMENTO_RESUMO : undefined, integral: resumo, semQuestoes: acao === "criar_questoes" || acao === "criar_flashcards", temaSeSemTeoria: acao === "criar_questoes" || acao === "criar_flashcards" });
  const semFoco = "";
  // Rede de segurança (a checagem principal é antes da proposta): assunto que nenhum anexo
  // menciona não vira itens de outro assunto.
  if (!resumo && foco && !escopo.semTeoria && (!escopo.texto || (escopo.avisos.semRelevancia || []).length === ids.length)) {
    throw new Error(`Nenhum anexo fala de “${foco}”. Não gerei nada: peça sem o assunto para usar o conteúdo dos anexos, ou anexe material desse assunto.`);
  }
  if (!escopo.texto && !escopo.semTeoria) throw new Error("Os arquivos anexados não têm texto que eu consiga usar."); // semTeoria (Onda 4): o store gera pelo tema
  // O que realmente seguiu para a IA — o resultado não pode dar a entender «o arquivo todo»
  // quando houve seleção de trechos.
  const av = escopo.avisos || {};
  const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
  const usado = !resumo && av.disponivel && av.caracteres < av.disponivel
    ? ` Usei ${fmt(av.caracteres)} de ${fmt(av.disponivel)} caracteres dos anexos (${foco && !semFoco ? `os trechos mais ligados a “${foco}”` : "uma amostra espalhada pelo conteúdo"}).`
    : "";
  // Só o que de fato FALTOU ler (os avisos também trazem informação, como «Lidas todas as 2 páginas»).
  const naoLido = (escopo.avisosArquivos || []).some((x) => /NÃO lid/i.test(x)) ? " Parte dos arquivos não foi lida (veja o aviso nos anexos)." : "";
  const deQuem = nomes.length === 1 ? `“${nomes[0]}”` : `${nomes.length} arquivos anexados`;
  // Rótulo do lote («Praticando só as N questões recém-geradas <rot>»).
  const rot = (nomes.length === 1 ? `do anexo “${nomes[0]}”` : `de ${nomes.length} arquivos anexados`).slice(0, 60);
  await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
  const lote = store.iniciarLoteGeracao(rot);
  try {
    if (acao === "criar_resumo") {
      escopo.resumoOpts = { onProgresso: (i, n) => { if (n > 1) toast(`Resumindo a parte ${i} de ${n}…`); } };
      const r = await store.gerarResumoDeEscopo(escopo);
      if (!r) throw new Error("A IA não devolveu o resumo. Tente de novo.");
      app.navigate("resumos", { abrirPagina: r.id });
      const inc = r.origem && r.origem.incompleto;
      return inc
        ? `Resumo INCOMPLETO de ${deQuem}: a parte ${inc.parte} de ${inc.de} falhou (${inc.motivo}). Salvei o que ficou pronto, marcado como incompleto.`
        : `Resumo de ${deQuem} pronto, com o texto inteiro dos anexos: abri como página do Caderno.${naoLido}`;
    }
    if (acao === "criar_mapa_mental") {
      const m = await store.gerarMapaMentalDeEscopo(escopo);
      if (!m) throw new Error("Não consegui montar o mapa a partir dos anexos.");
      abrirMapaCompleto(store, app, m);
      return `Mapa mental de ${deQuem} gerado e aberto.${semFoco}${usado}${naoLido}`;
    }
    const n = clampInt(p.n, 1, QTD_MAX_CHAT, acao === "criar_flashcards" ? 6 : 5);
    const d = dif(p.dificuldade);
    if (acao === "criar_flashcards") {
      const adiado = await store.adiarFlashcards(lote, () => store.gerarFlashcardsDeEscopo(escopo, n, d));
      return concluirFlashcards(store, app, adiado, n, rot, `a partir de ${deQuem} (nível ${NIVEL[d]})`, `${semFoco}${usado}${naoLido}`, d, { anexos: true });
    }
    const ce = p.formato === "ce";
    const { n: q, lote: loteQ, nota } = await questoesComLote(store, { n, ce, dificuldade: d, rot, aninhado: true }, () => (ce ? store.gerarQuestoesCEDeEscopo(escopo, n, d) : store.gerarQuestoesDeEscopo(escopo, n, d)));
    if (!q) throw new Error("A IA não devolveu nenhuma questão válida a partir dos anexos. Tente de novo.");
    app.navigate(ce ? "pratica-ce" : "pratica", { lote: loteQ, loteRotulo: rot });
    return `Criei ${q} ${ce ? (q === 1 ? "item Certo/Errado" : "itens Certo/Errado") : q === 1 ? "questão" : "questões"} a partir de ${deQuem} (nível ${NIVEL[d]}).${nota}${semFoco}${usado}${naoLido}`;
  } finally {
    store.encerrarLoteGeracao();
  }
}

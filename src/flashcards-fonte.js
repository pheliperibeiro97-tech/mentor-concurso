// Conferência mecânica dos flashcards gerados pela IA contra a FONTE (sem chamada extra).
// A IA é instruída a não repetir conceito e a não trazer o que a fonte não diz; isto confere:
//  - repetição: mesmo conceito declarado, mesmo trecho de apoio ou resposta quase igual;
//  - apoio: o trecho citado tem de estar na fonte, e o verso não pode trazer artigo, número ou
//    vocabulário que a fonte não tem (a régua é lexical: pega acréscimo, não prova a verdade).
// Puro: usado pelo ia-provider (antes de devolver), pelo store e pelos testes.
import { normalizarDificuldade } from "./niveis.js";
import { semComplementos } from "./complementos.js";

const STOP = new Set(("a o e de da do das dos em no na nos nas um uma uns umas para por com sem que se " +
  "ao aos à às ou como mais menos sua seu suas seus qual quais quando onde porque pelo pela pelos pelas " +
  "este esta isto esse essa isso aquele aquela entre sobre sob até não sim são ser foi era há já também " +
  "caso casos regra geral forma modo pode podem deve devem tem têm ter sendo está estão lhe the").split(" "));

export function normalizar(t) {
  return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/§/g, " par ").replace(/[^a-z0-9]+/g, " ").trim();
}
// Palavras de conteúdo, reduzidas ao radical curto (5 letras): «subjetiva»≈«subjetivo».
// Palavras de enunciado que qualquer cartão usa sem acrescentar conteúdo («prazo», «define»).
const GENERICAS = new Set("prazo inici parti termo defin carac estab confi conce hipot requi eleme aplic consi signi corre exemp respo pergu afirm verda falso certo errad princi".split(" "));
export function radicais(t) {
  return normalizar(t).split(" ").filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.slice(0, 5)).filter((r) => !GENERICAS.has(r));
}
// Fração do menor conjunto contida no maior (um verso curto dentro de um longo conta como igual).
export function contido(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let i = 0; for (const x of A) if (B.has(x)) i++;
  return i / Math.min(A.size, B.size);
}
export function jaccard(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let i = 0; for (const x of A) if (B.has(x)) i++;
  return i / (A.size + B.size - i);
}
// Artigos e números citados («art. 186», «§ 3º», «3 anos», «2002»).
function referencias(t) {
  const n = normalizar(t);
  const arts = [...n.matchAll(/\barts? (\d+)/g)].map((m) => "art " + m[1]);
  const nums = [...n.matchAll(/\b(\d+)\b/g)].map((m) => m[1]);
  return { arts, nums };
}

// O trecho de apoio está na fonte? Aceita reticências e pequenas diferenças: ≥85% dos radicais
// do trecho na fonte e pelo menos 3 deles.
export function trechoNaFonte(trecho, fonte) {
  const t = normalizar(trecho);
  if (!t) return false;
  const f = normalizar(fonte);
  if (t.length >= 15 && f.includes(t)) return true;
  const rs = radicais(trecho);
  if (rs.length < 3) return false;
  const F = new Set(radicais(fonte));
  return rs.filter((r) => F.has(r)).length / rs.length >= 0.85;
}

// O que o verso traz que a fonte não tem: artigos, números e a fração de vocabulário novo.
export function acrescimos(card, fonte) {
  const F = new Set(radicais(fonte));
  const refF = referencias(fonte);
  const refV = referencias(card.verso);
  const arts = refV.arts.filter((a) => !refF.arts.includes(a));
  const nums = refV.nums.filter((x) => !refF.nums.includes(x));
  // O verso pode repetir palavras da própria pergunta (a frente costuma vir da fonte também).
  const base = new Set([...F]);
  const rs = [...new Set(radicais(card.verso))];
  const novos = rs.filter((r) => !base.has(r));
  return { arts, nums, novos, fracao: rs.length ? novos.length / rs.length : 0, total: rs.length };
}

export const LIMIAR_NOVO = 0.4; // mais de 40% do vocabulário do verso fora da fonte = acréscimo
// Repetição: resposta quase igual (0,7) ou pergunta+resposta muito parecidas (0,6). Um cartão de
// contraste repete palavras do outro de propósito; 0,5 o acusava (validado nos casos do teste).
export const LIMIAR_REPETIDO = 0.7;
export const LIMIAR_REPETIDO_PAR = 0.6;

export function semApoio(card, fonte) {
  fonte = semComplementos(fonte); // Etapa 5 (§13.4): complemento da IA não é apoio
  if (card.trecho != null && !trechoNaFonte(card.trecho, fonte)) return "o trecho citado não está na fonte";
  const a = acrescimos(card, fonte);
  if (a.arts.length) return `cita ${a.arts.join(", ").replace(/art /g, "art. ")}, que a fonte não traz`;
  if (a.nums.length) return `traz ${a.nums.join(", ")}, que a fonte não traz`;
  if (a.total >= 3 && a.fracao > LIMIAR_NOVO) return "a resposta vai além do que a fonte diz";
  const ex = exclusividade(card, card.trecho && trechoNaFonte(card.trecho, fonte) ? card.trecho : fonte);
  if (ex) return ex;
  return "";
}

// EXCLUSIVIDADE OU GENERALIDADE INFERIDA. A fonte diz «o despacho interrompe»; o cartão não pode
// virar «só o despacho interrompe» nem perguntar «qual ato interrompe», que pede o único. Também
// «sempre», «nunca», «todos», «qualquer», «nenhum»: o cartão só os usa se a fonte (o trecho de
// apoio, quando há) os usa. Comparação por família de palavras, sem acento.
const FAMILIAS = [
  ["só/somente/apenas", /\b(so|somente|apenas|unicamente)\b/],
  ["único", /\b(unic[oa]s?|exclusiv\w*)\b/],
  ["sempre", /\bsempre\b/],
  ["nunca", /\b(nunca|jamais)\b/],
  ["todos/qualquer", /\b(tod[oa]s|qualquer|quaisquer)\b/],
  ["nenhum", /\b(nenhum|nenhuma)\b/],
];
// «Qual (é) o ato/meio/causa…» pede O ÚNICO; «quais», no plural, não.
const PEDE_UNICO = /\bqual\s+(e\s+)?((o|a)\s+)?(ato|meio|causa|forma|fato|evento|hipotese|situacao|instrumento|modo)\b/;
export function exclusividade(card, apoio) {
  const ap = normalizar(apoio);
  // Num caso concreto (duas frases ou oração condicional «Se <sujeito>..., <pergunta>?»), o fato
  // narrado é a hipótese, não uma afirmação («João só descobriu...», «Se João apenas...»): confere
  // a exclusividade só na pergunta e na resposta (teste real r4 + calibração Etapa 6).
  const bruta = String(card.frente || "").trim();
  const frases = bruta.split(/[.!;]\s+/);
  let partePergunta = bruta;
  if (frases.length > 1 && fatoNarrado(bruta)) {
    partePergunta = frases[frases.length - 1];
  } else if (/^se\s/i.test(semAcento(bruta)) && bruta.includes(",")) {
    const idxV = bruta.indexOf(",");
    if (SUJEITO.test(semAcento(bruta.slice(0, idxV)))) partePergunta = bruta.slice(idxV + 1);
  }
  const frente = normalizar(partePergunta), verso = normalizar(card.verso);
  if (PEDE_UNICO.test(frente) && !FAMILIAS[1][1].test(ap)) return "a pergunta pede o único meio ou ato, e a fonte não diz que é o único";
  for (const [nome, re] of FAMILIAS) {
    if ((re.test(frente) || re.test(verso)) && !re.test(ap)) return `diz “${nome}”, e a fonte não afirma isso`;
  }
  return "";
}

// QUALIDADE OBJETIVA (Etapa 6): descarta apenas defeitos inequívocos (sem limiar não calibrado
// que penalize perguntas técnicas ou respostas explicativas legítimas).
const VERSO_CE_EM_QA = /^\s*(?:incorret[oa]|corret[oa]|fals[oa]|verdadeir[oa])\s*(?:[.:,;\-—!]|$)/i;
// Onda 2: 900 cortava verso com fundamento completo (regra, exceção e porquê). O teto só barra o que já
// não é flashcard.
export const MAX_VERSO_CHARS = 1500;
export function defeitoQualidade(card) {
  if (!card) return "";
  const frente = String(card.frente || "").trim();
  const verso = String(card.verso || "").trim();
  if (!frente || !verso) return "frente ou verso vazio";
  if (card.tipo !== "afirmacao" && VERSO_CE_EM_QA.test(verso)) {
    return "qualidade: verso começa como certo/errado em pergunta aberta";
  }
  const vNorm = normalizar(verso);
  if (/^(sim|nao)\b/.test(vNorm)) {
    const resto = vNorm.replace(/^(sim|nao)\b/, "").trim();
    if (radicais(resto).length < 2) return "qualidade: resposta de sim/não sem motivo";
  }
  const fNorm = normalizar(frente);
  if (vNorm.length >= 25 && vNorm.split(" ").length >= 4 && fNorm.includes(vNorm)) {
    return "qualidade: a frente entrega literalmente a resposta";
  }
  if (verso.length > MAX_VERSO_CHARS) {
    return "qualidade: verso longo demais para um flashcard";
  }
  return "";
}

// Confirma que ao menos uma frase do verso afirma positivamente o efeito obstativo/suspensivo
// relacionando a causa (ex.: reclamação ou inquérito civil) à decadência/prazo, sem negá-lo
// («não obsta», «não impede», «não é obstada», «sem obstar») nem usar o verbo em outro contexto.
const VERBO_OBSTATIVO = /\b(obsta\w*|imped\w*|suspend\w*|interromp\w*|pausa\w*|para a contagem)\b/g;
const NEGACAO_PROXIMA = /\b(nao|nunca|jamais|nem|sem)\b|\bdeix\w*\s+de\b/;
function afirmaEfeitoObstativo(versoBruto, causaRe) {
  const frases = String(versoBruto || "").split(/[.;!?\n]+/);
  for (const fr of frases) {
    const o = normalizar(fr);
    if (!o || !causaRe.test(o) || !/\b(decadenc\w*|prazo|contagem)\b/.test(o)) continue;
    if (/\b(decadenc\w*|prazo|contagem)\b(?:\s+\w+){0,5}\s+nao\s+corre\b/.test(o)) return true;
    VERBO_OBSTATIVO.lastIndex = 0;
    let m;
    while ((m = VERBO_OBSTATIVO.exec(o))) {
      const antes = o.slice(0, m.index).trim().split(/\s+/).slice(-3).join(" ");
      if (!NEGACAO_PROXIMA.test(antes)) return true;
    }
  }
  return false;
}

// Verifica se a frente narra fato que aciona causa obstativa prevista na fonte sobre prazo/decadência,
// mas o verso responde sobre o prazo omitindo ou negando essa ressalva (regressão real de L4_muito_dificil_CDC).
export function omiteRessalvaDaFonte(card, fonte) {
  if (!card || !fonte) return "";
  const f = normalizar(card.frente);
  const src = normalizar(fonte);
  const perguntaPrazo = /\b(prazo|decadenc\w*|prescric\w*|dias|meses|anos)\b/.test(f);
  if (!perguntaPrazo) return "";
  if (/\bobsta\w*\b/.test(src) && /\breclamac\w*\b/.test(src) && /\breclam\w*\b/.test(f)
    && !afirmaEfeitoObstativo(card.verso, /\breclam\w*\b/)) {
    return "qualidade: resposta omite ressalva da fonte (reclamação obsta a decadência)";
  }
  if (/\bobsta\w*\b/.test(src) && /\binquerito civil\b/.test(src) && /\binquerito civil\b/.test(f)
    && !afirmaEfeitoObstativo(card.verso, /\binquerito civil\b/)) {
    return "qualidade: resposta omite ressalva da fonte (inquérito civil obsta a decadência)";
  }
  return "";
}

// NÍVEL (revisão 4). O modelo marca cada cartão (lembranca | aplicacao | contraste | excecao), mas a
// marca não basta: só conta como DIFÍCIL a pergunta que aplica uma regra a um CASO CONCRETO ou que
// CONTRASTA conceitos. Enumeração («em que hipóteses…», «quais os requisitos…»), definição e regra
// em abstrato são lembrança, seja qual for a marca. A verificação é pela forma (lexical).
const FORMA_LEMBRANCA = /^(qual|quais)\s+(e|sao)?\s*(o|a|os|as)?\s*(\w+\s+)?(prazo|marco|conceito|definicao|requisitos?|elementos?|pressupostos?|efeito juridico)\b|^o que (e|sao|define|extingue|atinge|caracteriza|significa)\b|^em quanto tempo\b|^quant[oa]s?\b|^qual e o prazo\b|^a partir de (que|qual) (momento|marco|data)\b|^quando (comeca|inicia|se inicia)\b/;
const VERSO_SO_PRAZO = /^(\S+\s+){0,4}?((o|esse|este) prazo (e|sera) (de )?|prescreve em |decai em |em |de |e de )?(\S+ ){1,2}(anos?|meses|dias|horas|vezes?)$/;
// Caso concreto (revisão 4): um FATO narrado com um sujeito, e depois a pergunta. Conta: (a) uma
// frase antes da pergunta com sujeito determinado («João teve o nome inscrito…. Precisa provar?»,
// «Em um contrato, as partes estipularam…. O juiz pode…?»); (b) «em um caso / numa situação de…»;
// (c) «Se» com sujeito determinado («Se uma empresa inscreve…, o consumidor precisa…?»).
// Não conta: o sujeito genérico numa pergunta só («Um devedor pode renunciar…? Quais requisitos?»)
// nem a regra em abstrato com «se» («Se a decadência for convencional, o juiz pode…?»).
const SUJEITO = /\b(joao|maria|pedro|ana|jose|carlos|paulo|beatriz|antonio|fernanda|lucas|marcos|fulano|beltrano|ciclano)\b|\b(um|uma)\s+[a-z]{3,}|\bas partes\b|\bo (credor|devedor|autor|reu|consumidor|empregado|empregador|segurado|locatario|locador|comprador|vendedor|herdeiro|servidor)\b/;
const CASO_EXPLICITO = /\b(em|num|numa|no) (um |uma )?(caso|situacao)\b/;
const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function fatoNarrado(frente) {
  const frases = semAcento(frente).trim().split("?")[0].split(/[.!;]\s+/);
  return frases.length > 1 && frases.slice(0, -1).some((x) => SUJEITO.test(x));
}
function ehCaso(frente) {
  const t = semAcento(frente).trim();
  if (CASO_EXPLICITO.test(t)) return true;
  if (/^se\s/.test(t)) return SUJEITO.test(t.split(",")[0]);
  return fatoNarrado(frente);
}
// Contraste: a pergunta pede a diferença entre dois conceitos.
const CONTRASTE = /\b(diferen\w*|distin\w*|contrast\w*|compar\w*|versus)\b/;
export function ehLembranca(card) {
  const t = String(card.nivel || "").toLowerCase();
  if (t.startsWith("lembr")) return true;
  if (!/^(aplica|contrast|excec)/.test(normalizar(t))) return true; // sem marca confiável: não conta como difícil
  // Verso que só dá um prazo ou uma quantidade («O prazo é de dez anos.») é lembrança, mesmo
  // com a pergunta em forma de caso.
  if (VERSO_SO_PRAZO.test(normalizar(card.verso).replace(/[.!]+$/, "").trim())) return true;
  const f = normalizar(card.frente);
  if (CONTRASTE.test(f) || ehCaso(card.frente)) return false;
  return true; // enumeração, definição ou regra em abstrato
}
// Mantida para quem a usa nos testes: a forma de lembrança mais comum.
export const formaDeLembranca = (frente) => FORMA_LEMBRANCA.test(normalizar(frente));
export const NIVEIS_DIFICEIS = new Set(["dificil", "muito_dificil"]);
export const MAX_TENTATIVAS_FC = 3; // 1 rodada inicial + até 2 tentativas manuais («Tentar de novo»)

// Hash determinístico de 64 bits (dois FNV-1a 32-bit) sobre o texto COMPLETO: evita colisões
// entre blocos que compartilham tamanho, prefixo e sufixo mas diferem no miolo.
function hashTextoCompleto(t) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + (i & 255)), 0x85ebca6b) >>> 0;
  }
  return `${t.length}:${h1.toString(16)}:${h2.toString(16)}`;
}

// Chave determinística por fonte/tópico/bloco usando o texto completo.
export function chaveSubpedidoFC(pedido) {
  const f = pedido && pedido.fonte;
  const base = f && f.tipo && f.id
    ? `${f.tipo}:${f.id}:${pedido.topicoId || ""}`
    : (pedido && pedido.topicoId ? `top:${pedido.topicoId}` : "sem");
  const t = String((pedido && pedido.texto) || "").trim();
  return `${base}|${hashTextoCompleto(t)}`;
}

// Regras literais distintas verificáveis na fonte (Etapa 6 — critério heurístico para muito_dificil).
// A declaração da IA sozinha não prova dificuldade: cada regra precisa estar na fonte e ser distinta.
export function regrasValidasNaFonte(card, fonte) {
  if (!card || !Array.isArray(card.regras) || !fonte) return [];
  const validas = [];
  for (const r of card.regras) {
    const txt = String(r || "").trim();
    if (!txt || !trechoNaFonte(txt, fonte)) continue;
    const rs = radicais(txt);
    if (!rs.length) continue;
    const dup = validas.some((v) => {
      const rv = radicais(v);
      return jaccard(rs, rv) >= 0.6 || contido(rs, rv) >= 0.8;
    });
    if (!dup) validas.push(txt);
  }
  return validas;
}

const FORMA_MEDIO = /\b(por que|porque|qual o efeito|que efeito|qual a consequencia|consequencia|como se aplica|qual o fundamento|o que acontece|efeito juridico)\b/;
// Classificação heurística em 4 faixas (lexical/estrutural; não comprova mérito jurídico):
//  1 = lembrança direta (fácil)
//  2 = explicação / efeito / aplicação simples (médio)
//  3 = caso concreto ou contraste explícito (difícil)
//  4 = faixa 3 + >= 2 regras literais distintas verificáveis na fonte (muito difícil)
export function faixaNivelFlashcard(card, fonte = "") {
  if (!card) return 1;
  if (!ehLembranca(card)) {
    const nRegras = typeof card._regrasValidas === "number"
      ? card._regrasValidas
      : (fonte ? regrasValidasNaFonte(card, fonte).length : 0);
    return nRegras >= 2 ? 4 : 3;
  }
  const f = normalizar(card.frente);
  const v = normalizar(card.verso).replace(/[.!]+$/, "").trim();
  if (FORMA_MEDIO.test(f) && !VERSO_SO_PRAZO.test(v) && radicais(v).length >= 3) return 2;
  return 1;
}

// Avalia o resultado de uma geração (já conferida) contra o pedido. `cards` são os aceitos.
// Devolve o que criar em cada escolha, se dá para gravar direto e a composição real do misto.
export function avaliarGeracao({ cards = [], conferencias = [], descartadosEntrePartes = [], falha = null, rodadas = 1, maxRodadas = MAX_TENTATIVAS_FC }, pedidos, dificuldade = "medio") {
  const dif = normalizarDificuldade(dificuldade);
  const exigeNivel = NIVEIS_DIFICEIS.has(dif);
  const limite = Math.max(pedidos, 0) || cards.length;
  const faixaDe = (c) => (typeof c._faixa === "number" ? c._faixa : faixaNivelFlashcard(c));
  const fMap = new Map(cards.map((c) => [c, faixaDe(c)]));

  // Prioriza titulares de cada parte/fonte (!c._sobraSub) antes de sobras (!!c._sobraSub)
  // dentro de cada faixa, preservando a distribuição entre fontes e expondo sobras em `extras`.
  const titularesAntes = (arr) => [...arr.filter((c) => !c._sobraSub), ...arr.filter((c) => !!c._sobraSub)];

  let paraCriar, misto, extras = [];
  if (dif === "muito_dificil") {
    const f4 = titularesAntes(cards.filter((c) => fMap.get(c) >= 4));
    const f3 = titularesAntes(cards.filter((c) => fMap.get(c) === 3));
    const f2 = titularesAntes(cards.filter((c) => fMap.get(c) === 2));
    const f1 = titularesAntes(cards.filter((c) => fMap.get(c) <= 1));
    paraCriar = f4.slice(0, limite);
    extras = f4.slice(limite);
    misto = [...paraCriar, ...f3, ...f2, ...f1].slice(0, limite);
  } else if (dif === "dificil") {
    const f34 = titularesAntes([...cards.filter((c) => fMap.get(c) >= 4), ...cards.filter((c) => fMap.get(c) === 3)]);
    const f2 = titularesAntes(cards.filter((c) => fMap.get(c) === 2));
    const f1 = titularesAntes(cards.filter((c) => fMap.get(c) <= 1));
    paraCriar = f34.slice(0, limite);
    extras = f34.slice(limite);
    misto = [...paraCriar, ...f2, ...f1].slice(0, limite);
  } else if (dif === "medio") {
    const ord = [...titularesAntes(cards.filter((c) => fMap.get(c) >= 2)), ...titularesAntes(cards.filter((c) => fMap.get(c) <= 1))];
    paraCriar = ord.slice(0, limite);
    extras = ord.slice(limite);
    misto = paraCriar;
  } else {
    const ord = [...titularesAntes(cards.filter((c) => fMap.get(c) <= 1)), ...titularesAntes(cards.filter((c) => fMap.get(c) >= 2))];
    paraCriar = ord.slice(0, limite);
    extras = ord.slice(limite);
    misto = paraCriar;
  }

  const extrasMisto = exigeNivel ? misto.slice(paraCriar.length) : [];
  const faixasExtras = {
    f3: extrasMisto.filter((c) => fMap.get(c) === 3).length,
    f2: extrasMisto.filter((c) => fMap.get(c) === 2).length,
    f1: extrasMisto.filter((c) => fMap.get(c) <= 1).length,
  };
  const dificeis = cards.filter((c) => fMap.get(c) >= 3);
  const descartados = [...conferencias.flatMap((c) => c.descartados || []), ...descartadosEntrePartes];
  const motivo = conferencias.map((c) => c.limite && c.limite.motivo).find(Boolean) || "";
  return {
    pedidos, dificuldade: dif, exigeNivel, paraCriar, misto,
    extras: !falha && paraCriar.length >= pedidos ? extras : [],
    falha: falha || null,
    rodadas, maxRodadas, podeRepetir: rodadas < maxRodadas,
    nNoNivel: paraCriar.length,
    nNivelMenor: extrasMisto.length,
    faixasExtras,
    nDificeis: dif === "muito_dificil" ? paraCriar.length : Math.min(dificeis.length, limite),
    nLembranca: exigeNivel ? extrasMisto.length : paraCriar.filter((c) => ehLembranca(c)).length,
    ok: !falha && paraCriar.length >= pedidos,
    descartes: resumoDescartes(descartados), motivo,
  };
}

export function repete(a, b) {
  const ca = normalizar(a.conceito), cb = normalizar(b.conceito);
  // O mesmo rótulo só é repetição se o conteúdo também coincide: a IA às vezes usa um tema amplo
  // («Responsabilidade civil») para fatos distintos (culpa x atividade de risco) — teste real r3.
  if (ca && cb && ca === cb && (contido(radicais(a.trecho || ""), radicais(b.trecho || "")) >= 0.6 || contido(radicais(a.verso), radicais(b.verso)) >= 0.6)) return "mesmo conceito";
  if (a.trecho && b.trecho && jaccard(radicais(a.trecho), radicais(b.trecho)) >= 0.8) return "mesmo trecho da fonte";
  const va = radicais(a.verso), vb = radicais(b.verso);
  if (va.length >= 3 && vb.length >= 3 && jaccard(va, vb) >= LIMIAR_REPETIDO) return "mesma resposta";
  if (jaccard(radicais(a.frente + " " + a.verso), radicais(b.frente + " " + b.verso)) >= LIMIAR_REPETIDO_PAR) return "mesma pergunta e resposta";
  return "";
}

// Devolve { aceitos, descartados: [{ card, motivo }] }. `fonte` vazia = sem conferência de apoio
// (só repetição e qualidade). `n` corta o excesso (a IA às vezes devolve mais do que o pedido).
// `opts.existentes`: cartões já salvos no mesmo escopo (impede repetição entre lotes).
export function conferirFlashcards(cards, fonte, n = Infinity, opts = {}) {
  const aceitos = [], descartados = [], barreiras = [];
  const existentes = Array.isArray(opts.existentes) ? opts.existentes : [];
  const checarQualidade = opts.qualidade !== false;
  for (const c of cards || []) {
    if (!c || !c.frente || !c.verso) continue;
    if (checarQualidade) {
      const q = defeitoQualidade(c) || (fonte ? omiteRessalvaDaFonte(c, fonte) : "");
      if (q) { descartados.push({ card: c, motivo: q }); continue; }
    }
    // Onda 2 (princípio 3, material é base e não teto): o que o material não traz deixa de derrubar o
    // cartão. Vira sinal para a revisão da IA, que confere a correção jurídica, e o cartão aparece
    // identificado como «conhecimento geral».
    const s = fonte ? semApoio(c, fonte) : "";
    if (s) {
      Object.defineProperty(c, "_sinais", { value: [s], enumerable: false, configurable: true, writable: true });
      if (!/trecho citado/.test(s)) c.alemDoMaterial = true;
    }
    // Frente 63 (C10): o cartão descartado por repetir um já salvo continua barrando os irmãos do
    // mesmo lote. Sem isto, ao regerar da mesma fonte, a quase-cópia do salvo (sem `conceito`
    // gravado) passava, e o cartão bom era o descartado.
    const igualExist = existentes.map((x) => [x, repete(c, x)]).find(([, m]) => m);
    if (igualExist) { descartados.push({ card: c, motivo: `repete outro cartão (${igualExist[1]})` }); barreiras.push(c); continue; }
    const igualBarr = barreiras.map((x) => [x, repete(c, x)]).find(([, m]) => m);
    if (igualBarr) { descartados.push({ card: c, motivo: `repete outro cartão (${igualBarr[1]})` }); continue; }
    const igual = aceitos.map((x) => [x, repete(c, x)]).find(([, m]) => m);
    if (igual) { descartados.push({ card: c, motivo: `repete outro cartão (${igual[1]})` }); continue; }
    if (aceitos.length >= n) continue;
    if (fonte) {
      const nReg = regrasValidasNaFonte(c, fonte).length;
      Object.defineProperty(c, "_regrasValidas", { value: nReg, enumerable: false, configurable: true });
      Object.defineProperty(c, "_faixa", { value: faixaNivelFlashcard(c, fonte), enumerable: false, configurable: true });
    }
    aceitos.push(c);
  }
  return { aceitos, descartados };
}

// Coletor opcional: quem gera em várias chamadas (resumo, documento em partes, anexos) junta
// aqui o que cada chamada pediu, aceitou e descartou, para dizer o resultado de uma vez.
let coletor = null;
export function coletarConferencias(lista) { const antes = coletor; coletor = lista; return antes; }
export function registrarConferencia(info) { if (coletor) coletor.push(info); }

// Texto curto para o aviso: «2 repetiam outro cartão; 1 trazia o que a fonte não diz».
export function resumoDescartes(descartados) {
  const rep = descartados.filter((d) => d.motivo.startsWith("repete")).length;
  const qual = descartados.filter((d) => d.motivo.startsWith("qualidade:")).length;
  const excl = descartados.filter((d) => /único|não afirma isso/.test(d.motivo)).length;
  const rev = descartados.filter((d) => /^revisão da IA/.test(d.motivo)).length;
  const apoio = descartados.length - rep - qual - excl - rev;
  const p = [];
  if (rep) p.push(`${rep} ${rep === 1 ? "repetia outro cartão" : "repetiam outros cartões"}`);
  if (qual) p.push(`${qual} ${qual === 1 ? "não passou na checagem de qualidade (resposta entregue, sim/não sem motivo ou formato incompatível)" : "não passaram na checagem de qualidade (resposta entregue, sim/não sem motivo ou formato incompatível)"}`);
  if (rev) p.push(`${rev} ${rev === 1 ? "tinha erro que a revisão da IA não conseguiu corrigir" : "tinham erro que a revisão da IA não conseguiu corrigir"}`);
  if (apoio) p.push(`${apoio} ${apoio === 1 ? "trazia o que a fonte não diz" : "traziam o que a fonte não diz"}`);
  if (excl) p.push(`${excl} ${excl === 1 ? "dava a entender exclusividade ou regra geral que a fonte não afirma (“só”, “único”, “sempre”, “qual é o ato”)" : "davam a entender exclusividade ou regra geral que a fonte não afirma (“só”, “único”, “sempre”, “qual é o ato”)"}`);
  return p.join("; ");
}

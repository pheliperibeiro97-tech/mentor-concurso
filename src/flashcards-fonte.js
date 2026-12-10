// Conferência mecânica dos flashcards gerados pela IA contra a FONTE (sem chamada extra).
// A IA é instruída a não repetir conceito e a não trazer o que a fonte não diz; isto confere:
//  - repetição: mesmo conceito declarado, mesmo trecho de apoio ou resposta quase igual;
//  - apoio: o trecho citado tem de estar na fonte, e o verso não pode trazer artigo, número ou
//    vocabulário que a fonte não tem (a régua é lexical: pega acréscimo, não prova a verdade).
// Puro: usado pelo ia-provider (antes de devolver) e pelos testes.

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
  // Num caso concreto, o fato narrado é a hipótese, não uma afirmação («João só descobriu a autoria
  // seis meses depois»): confere a exclusividade só na pergunta e na resposta (teste real r4).
  const frases = String(card.frente || "").split(/[.!;]\s+/);
  const frente = normalizar(frases.length > 1 && fatoNarrado(card.frente) ? frases[frases.length - 1] : card.frente), verso = normalizar(card.verso);
  if (PEDE_UNICO.test(frente) && !FAMILIAS[1][1].test(ap)) return "a pergunta pede o único meio ou ato, e a fonte não diz que é o único";
  for (const [nome, re] of FAMILIAS) {
    if ((re.test(frente) || re.test(verso)) && !re.test(ap)) return `diz «${nome}», e a fonte não afirma isso`;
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
export const NIVEIS_DIFICEIS = new Set(["dificil", "muito_dificil", "avancada"]);

// Avalia o resultado de uma geração (já conferida) contra o pedido. `cards` são os aceitos.
// Devolve o que criar em cada escolha e se dá para gravar direto.
export function avaliarGeracao({ cards, conferencias = [], descartadosEntrePartes = [] }, pedidos, dificuldade = "medio") {
  const exigeNivel = NIVEIS_DIFICEIS.has(dificuldade);
  const todos = cards.slice(0, Math.max(pedidos, 0) || cards.length);
  const dificeis = cards.filter((c) => !ehLembranca(c)).slice(0, pedidos);
  const lembranca = todos.filter((c) => ehLembranca(c));
  const paraCriar = exigeNivel ? dificeis : todos;
  // Nível misto: os difíceis primeiro, completados com os de lembrança (sem passar do pedido).
  const misto = exigeNivel ? [...dificeis, ...cards.filter((c) => ehLembranca(c))].slice(0, pedidos) : todos;
  const descartados = [...conferencias.flatMap((c) => c.descartados || []), ...descartadosEntrePartes];
  const motivo = conferencias.map((c) => c.limite && c.limite.motivo).find(Boolean) || "";
  return {
    pedidos, dificuldade, exigeNivel, paraCriar, misto,
    nDificeis: dificeis.length, nLembranca: exigeNivel ? misto.length - dificeis.length : lembranca.length,
    ok: paraCriar.length >= pedidos,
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
// (só a de repetição). `n` corta o excesso (a IA às vezes devolve mais do que o pedido).
export function conferirFlashcards(cards, fonte, n = Infinity) {
  const aceitos = [], descartados = [];
  for (const c of cards || []) {
    if (!c || !c.frente || !c.verso) continue;
    const s = fonte ? semApoio(c, fonte) : "";
    if (s) { descartados.push({ card: c, motivo: "sem apoio na fonte: " + s }); continue; }
    const igual = aceitos.map((x) => [x, repete(c, x)]).find(([, m]) => m);
    if (igual) { descartados.push({ card: c, motivo: `repete outro cartão (${igual[1]})` }); continue; }
    if (aceitos.length >= n) continue;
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
  const excl = descartados.filter((d) => /único|não afirma isso/.test(d.motivo)).length;
  const apoio = descartados.length - rep - excl;
  const p = [];
  if (rep) p.push(`${rep} ${rep === 1 ? "repetia outro cartão" : "repetiam outros cartões"}`);
  if (apoio) p.push(`${apoio} ${apoio === 1 ? "trazia o que a fonte não diz" : "traziam o que a fonte não diz"}`);
  if (excl) p.push(`${excl} ${excl === 1 ? "dava a entender exclusividade ou regra geral que a fonte não afirma («só», «único», «sempre», «qual é o ato»)" : "davam a entender exclusividade ou regra geral que a fonte não afirma («só», «único», «sempre», «qual é o ato»)"}`);
  return p.join("; ");
}

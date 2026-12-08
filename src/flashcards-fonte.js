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
function radicais(t) {
  return normalizar(t).split(" ").filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.slice(0, 5)).filter((r) => !GENERICAS.has(r));
}
function jaccard(a, b) {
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
export const LIMIAR_REPETIDO = 0.5;

export function semApoio(card, fonte) {
  if (card.trecho != null && !trechoNaFonte(card.trecho, fonte)) return "o trecho citado não está na fonte";
  const a = acrescimos(card, fonte);
  if (a.arts.length) return `cita ${a.arts.join(", ").replace(/art /g, "art. ")}, que a fonte não traz`;
  if (a.nums.length) return `traz ${a.nums.join(", ")}, que a fonte não traz`;
  if (a.total >= 3 && a.fracao > LIMIAR_NOVO) return "a resposta vai além do que a fonte diz";
  return "";
}

export function repete(a, b) {
  const ca = normalizar(a.conceito), cb = normalizar(b.conceito);
  if (ca && cb && ca === cb) return "mesmo conceito";
  if (a.trecho && b.trecho && jaccard(radicais(a.trecho), radicais(b.trecho)) >= 0.8) return "mesmo trecho da fonte";
  const va = radicais(a.verso), vb = radicais(b.verso);
  if (va.length >= 3 && vb.length >= 3 && jaccard(va, vb) >= LIMIAR_REPETIDO) return "mesma resposta";
  if (jaccard(radicais(a.frente + " " + a.verso), radicais(b.frente + " " + b.verso)) >= LIMIAR_REPETIDO) return "mesma pergunta e resposta";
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
  const apoio = descartados.length - rep;
  const p = [];
  if (rep) p.push(`${rep} ${rep === 1 ? "repetia outro cartão" : "repetiam outros cartões"}`);
  if (apoio) p.push(`${apoio} ${apoio === 1 ? "trazia o que a fonte não diz" : "traziam o que a fonte não diz"}`);
  return p.join("; ");
}

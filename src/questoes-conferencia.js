// CONFERÊNCIA MECÂNICA das questões geradas pela IA (múltipla escolha e Certo/Errado), sem chamada
// extra. Só o que é mecânico e objetivo derruba a questão (princípio 3 do app/CLAUDE.md): formato, uma
// só alternativa correta, alternativas distintas, a correta visivelmente maior, cópia de questão do
// material, repetição e (no C/E) equilíbrio entre certos e errados.
// Onda 2 (20/12/2026): o material é BASE, não teto. Trecho que não está escrito igual na fonte, artigo
// que a fonte não traz e jurisprudência de fora deixaram de derrubar a questão: viram SINAIS que vão
// à revisão da IA (src/revisao-ia.js), que confere a correção jurídica e corrige o que achar.
// Puro: usado pelo ia-provider, pelo store e pelos testes.
import { normalizar, radicais, jaccard, contido } from "./flashcards-fonte.js";
import { normalizarDificuldade } from "./niveis.js";
import { semComplementos } from "./complementos.js";
import { temJurisprudencia, jurisprudenciaForaDaFonte, temTrechoInterpretavel, MODALIDADES_VERIFICAVEIS } from "./modalidades-banca.js";
import { resumoRevisaoIA } from "./revisao-ia.js";

export const ALTERNATIVAS_MC = 4;
// Onda 2: cada questão traz agora a justificativa completa e o porquê de cada alternativa. Com 25 por
// pedido a resposta passava do limite de saída e vinha cortada; 8 cabem com folga.
export const MAX_ITENS_POR_CHAMADA = 8;
// Teto contra laço infinito (pediu N, recebe N: o sistema pede de novo sozinho). Não é economia.
export const MAX_CHAMADAS_POR_LOTE = 40;

// Divisor puro (evita dependência circular com store.js).
const dividirAlvo = (total, partes) => {
  const k = Math.max(1, partes), base = Math.floor(total / k), resto = total % k;
  return Array.from({ length: k }, (_, i) => base + (i < resto ? 1 : 0));
};

// Quantidade de candidatas a pedir por chamada (buffer), nunca ultrapassando maxPorChamada e
// garantindo soma >= alvo (pedidos > maxPorChamada são divididos em múltiplos blocos).
export function fatiasDeChamada(alvo, { minFolga = 2, maxPorChamada = MAX_ITENS_POR_CHAMADA } = {}) {
  const a = Math.max(1, Math.floor(Number(alvo) || 1));
  const lim = Math.max(1, Math.floor(Number(maxPorChamada) || MAX_ITENS_POR_CHAMADA));
  const folga = (x) => Math.max(minFolga, Math.ceil(x * 0.4));
  const sub = a <= lim ? [a] : dividirAlvo(a, Math.ceil(a / lim));
  return sub.map((x) => Math.min(x + folga(x), lim));
}

// Cotas C/E para uma chamada de reposição: se falta só um lado, 100% da sobra vai para esse lado;
// se faltam ambos e a sobra é ímpar, desempate determinístico por maior falta e depois por baseCE.
export function cotasReposicaoCE(faltam, pedir, baseCE = { certos: 0, errados: 0 }) {
  const fc = Math.max(0, (faltam && faltam.certo) || 0);
  const fe = Math.max(0, (faltam && faltam.errado) || 0);
  const p = Math.max(1, Math.floor(Number(pedir) || 1));
  if (fc > 0 && fe === 0) return { certo: p, errado: 0 };
  if (fe > 0 && fc === 0) return { certo: 0, errado: p };
  if (fc === 0 && fe === 0) return cotasCE(p, baseCE, () => 0);
  if (p <= fc + fe) {
    const c = Math.min(fc, Math.round((p * fc) / (fc + fe)));
    return { certo: c, errado: p - c };
  }
  const sobra = p - (fc + fe);
  const meio = Math.floor(sobra / 2);
  let c = fc + meio, e = fe + meio;
  if (sobra % 2) {
    if (fc > fe) c++;
    else if (fe > fc) e++;
    else if ((baseCE.certos || 0) <= (baseCE.errados || 0)) c++;
    else e++;
  }
  return { certo: c, errado: e };
}

// Distribui cotas C/E faltantes entre todos os blocos de uma rodada de reposição.
export function distribuirCotasReposicaoCE(faltam, blocos, baseCE = { certos: 0, errados: 0 }) {
  if (!blocos.length) return [];
  if (blocos.length === 1) return [cotasReposicaoCE(faltam, blocos[0], baseCE)];
  const fc = Math.max(0, (faltam && faltam.certo) || 0);
  const fe = Math.max(0, (faltam && faltam.errado) || 0);
  if (fc > 0 && fe === 0) return blocos.map((b) => ({ certo: b, errado: 0 }));
  if (fe > 0 && fc === 0) return blocos.map((b) => ({ certo: 0, errado: b }));
  const fatC = dividirAlvo(fc, blocos.length), fatE = dividirAlvo(fe, blocos.length);
  const saldo = { certos: baseCE.certos || 0, errados: baseCE.errados || 0 };
  return blocos.map((b, i) => {
    const c = cotasReposicaoCE({ certo: fatC[i], errado: fatE[i] }, b, saldo);
    saldo.certos += c.certo; saldo.errados += c.errado;
    return c;
  });
}

// Consolida candidatos válidos de um lote (ou chamada): seleciona até n (ou cotasGlobais no C/E)
// e separa excedentes válidos como extras (no C/E, em pares equilibrados). Só marca descarte de
// equilíbrio quando falta um lado e sobra do outro (se registrarEquilibrio=true).
export function consolidarLote(candidatos, { formato = "mc", n = Infinity, cotas = null, registrarEquilibrio = false, planoAlvoModalidades = null } = {}) {
  const lista = Array.isArray(candidatos) ? candidatos : [];
  if (formato !== "ce" || !cotas) {
    if (!Array.isArray(planoAlvoModalidades) || !planoAlvoModalidades.length || !Number.isFinite(n) || lista.length <= n) {
      return { aceitos: lista.slice(0, n), extras: lista.slice(n), descartados: [], faltam: null };
    }
    const preciso = new Map();
    for (const p of planoAlvoModalidades) {
      const m = typeof p === "string" ? p : p && p.modalidade;
      if (m) preciso.set(m, (preciso.get(m) || 0) + 1);
    }
    const prio = [], resto = [];
    for (const q of lista) {
      const m = (q && q.modalidadePedido) || (q && q.geracao && q.geracao.modalidadePedido);
      if (m && (preciso.get(m) || 0) > 0) { prio.push(q); preciso.set(m, preciso.get(m) - 1); }
      else resto.push(q);
    }
    const ordenados = [...prio, ...resto];
    return { aceitos: ordenados.slice(0, n), extras: ordenados.slice(n), descartados: [], faltam: null };
  }
  const ehCerto = (q) => (typeof q.certo === "boolean" ? q.certo : q.gabarito === 0);
  const cAlvo = Math.max(0, cotas.certo || 0), eAlvo = Math.max(0, cotas.errado || 0);
  const candC = [], candE = [];
  for (const q of lista) (ehCerto(q) ? candC : candE).push(q);

  let aceitos = [], sobraC = [], sobraE = [];
  const temPlanoMod = Array.isArray(planoAlvoModalidades) && planoAlvoModalidades.length > 0;
  if (temPlanoMod && (candC.length > cAlvo || candE.length > eAlvo)) {
    const preciso = new Map();
    for (const p of planoAlvoModalidades) {
      const m = typeof p === "string" ? p : p && p.modalidade;
      if (m) preciso.set(m, (preciso.get(m) || 0) + 1);
    }
    const modDe = (q) => (q && q.modalidadePedido) || (q && q.geracao && q.geracao.modalidadePedido) || null;
    const modsC = new Set(candC.map(modDe).filter(Boolean));
    const modsE = new Set(candE.map(modDe).filter(Boolean));
    const escC = [], escE = [];
    const pegar = (cands, esc, alvo, filtro) => {
      for (const q of cands) {
        if (esc.length >= alvo) break;
        if (esc.includes(q)) continue;
        const m = modDe(q);
        if (m && (preciso.get(m) || 0) > 0 && filtro(m)) {
          esc.push(q);
          preciso.set(m, preciso.get(m) - 1);
        }
      }
    };
    // 1º passo: modalidades exclusivas de cada lado (evita que um lado consuma uma compartilhada e deixe exclusiva de fora).
    pegar(candC, escC, cAlvo, (m) => !modsE.has(m));
    pegar(candE, escE, eAlvo, (m) => !modsC.has(m));
    // 2º passo: demais modalidades do plano alvo.
    pegar(candC, escC, cAlvo, () => true);
    pegar(candE, escE, eAlvo, () => true);
    // 3º passo: completa cotas com os candidatos restantes de cada lado.
    const restoC = candC.filter((q) => !escC.includes(q));
    const restoE = candE.filter((q) => !escE.includes(q));
    const faltaC = Math.max(0, cAlvo - escC.length), faltaE = Math.max(0, eAlvo - escE.length);
    const finC = [...escC, ...restoC.slice(0, faltaC)];
    const finE = [...escE, ...restoE.slice(0, faltaE)];
    const escolhidosSet = new Set([...finC, ...finE]);
    aceitos = lista.filter((q) => escolhidosSet.has(q));
    sobraC = restoC.slice(faltaC);
    sobraE = restoE.slice(faltaE);
  } else {
    let rC = cAlvo, rE = eAlvo;
    for (const q of lista) {
      if (ehCerto(q)) { if (rC > 0) { aceitos.push(q); rC--; } else sobraC.push(q); }
      else { if (rE > 0) { aceitos.push(q); rE--; } else sobraE.push(q); }
    }
  }
  const rC = Math.max(0, cAlvo - aceitos.filter(ehCerto).length);
  const rE = Math.max(0, eAlvo - aceitos.filter((q) => !ehCerto(q)).length);
  const faltam = { certo: rC, errado: rE };
  const descartados = [];
  const extras = [];
  if (rC === 0 && rE === 0) {
    const pares = Math.min(sobraC.length, sobraE.length);
    for (let i = 0; i < pares; i++) extras.push(sobraC[i], sobraE[i]);
  } else if (registrarEquilibrio) {
    for (let i = 0; i < sobraC.length; i++) descartados.push({ tipo: "equilibrio", motivo: "passou da quantidade de itens certos" });
    for (let i = 0; i < sobraE.length; i++) descartados.push({ tipo: "equilibrio", motivo: "passou da quantidade de itens errados" });
  }
  return { aceitos, extras, descartados, faltam };
}

// Classificação de descartes para escolha determinística da parte na reposição única do lote:
// - recuperáveis (formato, tamanho, nivel): orientam repetir na mesma parte;
// - não recuperáveis na mesma parte (fonte, repeticao, copia): orientam buscar parte ainda não lida.
// (`numero` só ocorre em geração sem fonte; `equilibrio` só ocorre após consolidação global.)
const DESCARTES_RECUPERAVEIS = new Set(["formato", "tamanho", "nivel", "modalidade"]);
export function escolherParteReposicao(partes, usadas, statsPorParte = new Map(), escolherNaoLida = null) {
  if (!Array.isArray(usadas) || !usadas.length) return 0;
  if (usadas.length === 1) return usadas[0];
  const info = (idx) => {
    const st = statsPorParte instanceof Map ? statsPorParte.get(idx) : statsPorParte[idx];
    const descs = (st && st.descartados) || [];
    return {
      idx,
      rec: descs.filter((d) => DESCARTES_RECUPERAVEIS.has(d.tipo)).length,
      aceitos: (st && st.aceitos) || 0,
    };
  };
  const metricas = usadas.map(info);
  const comRec = metricas.filter((m) => m.rec > 0);
  if (comRec.length) {
    comRec.sort((a, b) => (b.rec - a.rec) || (a.aceitos - b.aceitos) || (a.idx - b.idx));
    return comRec[0].idx;
  }
  const usadasSet = new Set(usadas);
  const naoLidas = [];
  for (let i = 0; i < (partes || []).length; i++) if (!usadasSet.has(i)) naoLidas.push(i);
  if (naoLidas.length) {
    if (typeof escolherNaoLida === "function") {
      const esc = escolherNaoLida(naoLidas);
      if (Number.isInteger(esc) && !usadasSet.has(esc)) return esc;
    }
    return naoLidas[0];
  }
  metricas.sort((a, b) => (a.aceitos - b.aceitos) || (b.idx - a.idx));
  return metricas[0].idx;
}

// ---------- leitura estrita do que a IA devolveu ----------
// «A) texto», «b. texto», «(C) texto»: a letra é da tela, não do texto (e o embaralhamento a tornaria
// falsa). Exige o sinal depois da letra: «A posse…» e «E. coli» em minúscula não são rótulo.
export const limparAlternativa = (t) => String(t ?? "").replace(/^\s*(?:\(([A-Ea-e])\)|([A-Ea-e])\)|([A-E])\s*[-–.:](?=\s))\s*/, "").trim();

// Índice da correta, ou null. Nunca presume a primeira: gabarito ausente é defeito, não «A».
export function lerIndice(v, total) {
  if (typeof v === "string" && /^\s*\d+\s*$/.test(v)) v = Number(v);
  return Number.isInteger(v) && v >= 0 && v < total ? v : null;
}

// Aceita { alternativas: [{ texto, certa }] } (pedido) e { alternativas: ["…"], correta: 0 }.
export function lerQuestao(q) {
  if (!q || typeof q !== "object") return null;
  const brutas = Array.isArray(q.alternativas) ? q.alternativas : [];
  const objetos = brutas.some((a) => a && typeof a === "object");
  const alternativas = brutas.map((a) => limparAlternativa(a && typeof a === "object" ? a.texto : a));
  // O porquê de cada alternativa (Onda 2, decisão 1 do usuário): fica preso a ela no embaralhamento.
  const porques = brutas.map((a) => (a && typeof a === "object" ? String(a.porque || "").trim() : ""));
  let corretas;
  if (objetos) corretas = brutas.map((a, i) => (a && (a.certa === true || a.certa === "true") ? i : -1)).filter((i) => i >= 0);
  else { const i = lerIndice(q.correta, brutas.length); corretas = i === null ? [] : [i]; }
  return {
    enunciado: String(q.enunciado || "").trim(), alternativas, corretas,
    gabarito: corretas.length === 1 ? corretas[0] : null,
    trecho: String(q.trecho || "").trim(), justificativa: String(q.justificativa || "").trim(), regras: lerRegras(q.regras),
    porques: porques.some(Boolean) ? porques : [], alemDoMaterial: q.alemDoMaterial === true || q.alemDoMaterial === "true",
  };
}
const lerRegras = (r) => (Array.isArray(r) ? r : []).map((x) => String(x ?? "").trim()).filter(Boolean);
export function lerItemCE(x) {
  if (!x || typeof x !== "object") return null;
  const g = normalizar(x.gabarito);
  return {
    afirmacao: String(x.afirmacao || "").trim(),
    certo: g === "certo" ? true : g === "errado" ? false : null,
    trecho: String(x.trecho || "").trim(), justificativa: String(x.justificativa || "").trim(), regras: lerRegras(x.regras),
    alemDoMaterial: x.alemDoMaterial === true || x.alemDoMaterial === "true",
  };
}

// ---------- apoio na fonte ----------
const compacto = (t) => normalizar(t).replace(/ /g, "");
// Palavra que muda o sentido: se é ela que falta na fonte, o trecho não é cópia.
const DECISIVA = /^(\d+|nao|nem|nunca|jamais|sem|salvo|exceto|vedad[oa]s?|proibid[oa]s?|so|somente|apenas|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|metade|dobro|terco)$/;

const NEGACAO = /^(nao|nem|nunca|jamais|sem|salvo|exceto|vedad[oa]s?|proibid[oa]s?)$/;

// O trecho é cópia da fonte? Literal (sem acento, pontuação nem hifenização de PDF) ou cópia com
// deslize mínimo: ≥ 90% das palavras na mesma ordem, perto umas das outras, sem trocar número e sem
// pôr nem tirar negação («tratando-ase», inciso saltado). Com reticências, vale para cada pedaço.
export function trechoLiteral(trecho, fonte) {
  const pedacos = String(trecho || "").split(/\(\.\.\.\)|\[\.\.\.\]|\.\.\.|…/).filter((p) => compacto(p));
  // «Art. 26. (…) § 3º …»: o cabeçalho curto só precisa constar; um pedaço tem de ser frase.
  const F = compacto(fonte), curto = (p) => compacto(p).length < 10;
  return pedacos.some((p) => !curto(p)) && pedacos.every((p) => (curto(p) ? F.includes(compacto(p)) : pedacoLiteral(p, fonte)));
}
function pedacoLiteral(trecho, fonte) {
  if (compacto(fonte).includes(compacto(trecho))) return true;
  const P = normalizar(trecho).split(" "), W = normalizar(fonte).split(" ");
  if (P.length < 8) return false;
  for (let ini = 0; ini === 0 || ini < W.length; ini += P.length) if (copiaComDeslize(P, W.slice(ini, ini + P.length * 3))) return true;
  return false;
}
// Alinha P com W pela maior subsequência comum e olha o que ficou de fora dos dois lados.
function copiaComDeslize(P, W) {
  const m = P.length, k = W.length, L = Array.from({ length: m + 1 }, () => new Uint16Array(k + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) L[i][j] = P[i] === W[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  if (L[0][0] < m * 0.9) return false;
  let i = 0, j = 0, pulo = [];
  while (i < m) {
    if (j < k && P[i] === W[j]) {
      // Salto curto na fonte com negação no meio: o trecho tirou o «não». Salto longo é inciso pulado.
      if (i > 0 && pulo.length <= 3 && pulo.some((w) => NEGACAO.test(w))) return false;
      pulo = []; i++; j++;
    } else if (j < k && L[i][j + 1] >= L[i + 1][j]) pulo.push(W[j++]);
    else if (DECISIVA.test(P[i])) return false;
    else i++;
  }
  return true;
}

// Artigos, súmulas e leis citados. Prazos e valores ficam de fora: um caso prático os inventa.
function normas(t) {
  const n = String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/(\d)\.(?=\d{3}\b)/g, "$1");
  const s = new Set();
  for (const m of n.matchAll(/\b(?:arts?\.?|artigos?)\s*((?:\d+[ºo°]?(?:-[a-z]\b)?(?:\s*(?:,|e|a)\s*(?=\d))?)+)/g)) for (const d of m[1].matchAll(/\d+/g)) s.add("art. " + d[0]);
  for (const m of n.matchAll(/\bsumulas?\s*(?:vinculantes?\s*)?(?:n[ºo°.]*\s*)?(\d+)/g)) s.add("súmula " + m[1]);
  for (const m of n.matchAll(/\bleis?\s*(?:complementar(?:es)?\s*)?(?:n[ºo°.]*\s*)?(\d+)/g)) s.add("lei " + m[1]);
  return s;
}
// Regra de referências com material: verifica apenas se o número de artigo, súmula ou lei citado
// no enunciado, alternativa correta ou justificativa (não nos distratores) aparece em algum ponto
// do texto enviado — não confirma que a norma esteja correta nem que sustente a resposta.
// (Na geração sem fonte, aplica-se regra separada: citaNumeroNormativo proíbe números normativos
// no enunciado e em todas as alternativas.)
export function normasForaDaFonte(texto, fonte) {
  const nums = new Set((String(fonte || "").replace(/(\d)\.(?=\d{3}\b)/g, "$1").match(/\d+/g) || []));
  return [...normas(texto)].filter((x) => !nums.has(x.replace(/\D/g, "")));
}

// Sinais para a revisão da IA (não derrubam a questão). `texto` é o que a questão afirma como verdadeiro.
// Antes eram motivo de descarte: puniam a questão correta que vai além do material (princípio 3).
export function sinaisDeApoio(trecho, texto, fonte) {
  fonte = semComplementos(fonte);
  const s = [];
  if (trecho && !trechoLiteral(trecho, fonte)) s.push("o trecho indicado não está escrito assim no material");
  const fora = normasForaDaFonte(texto, fonte);
  if (fora.length) s.push(`cita ${fora.join(", ")}, que o material não traz: confira se está certo`);
  return s;
}

// ---------- repetição ----------
// O fato cobrado: a resposta (ou a afirmação), com o trecho que a sustenta.
export function repeteItem(a, b) {
  const ra = radicais(a.resposta), rb = radicais(b.resposta);
  if (a.pergunta && normalizar(a.pergunta + a.resposta) === normalizar(b.pergunta + b.resposta)) return "mesma pergunta e resposta";
  if (ra.length >= 3 && rb.length >= 3 && jaccard(ra, rb) >= 0.7) return "mesma resposta";
  if (a.trecho && b.trecho && jaccard(radicais(a.trecho), radicais(b.trecho)) >= 0.8 && contido(ra, rb) >= 0.6) return "mesmo ponto da fonte";
  return "";
}
// Contra as questões JÁ GUARDADAS a régua é mais estrita: no banco inteiro, duas questões podem ter a
// mesma resposta («três anos») e cobrar pontos diferentes. Repetição é a mesma pergunta, ou o mesmo
// trecho com a mesma resposta.
export function jaExiste(a, existentes) {
  const r = (x) => ({ p: radicais(x.pergunta || ""), r: radicais(x.resposta || ""), t: radicais(x.trecho || "") });
  const A = r(a);
  return (existentes || []).some((x) => {
    const B = x.rad || (x.rad = r(x));
    if (normalizar((a.pergunta || "") + a.resposta) === normalizar((x.pergunta || "") + x.resposta)) return true;
    const resposta = A.r.length >= 3 && B.r.length >= 3 ? jaccard(A.r, B.r) : 0;
    if (!A.p.length && !B.p.length) return resposta >= 0.7 || (A.t.length > 0 && B.t.length > 0 && jaccard(A.t, B.t) >= 0.8 && contido(A.r, B.r) >= 0.6);
    const pergunta = A.p.length >= 5 && B.p.length >= 5 ? jaccard(A.p, B.p) : 0;
    if (pergunta >= 0.8 || (pergunta >= 0.5 && resposta >= 0.6)) return true;
    return A.t.length > 0 && B.t.length > 0 && jaccard(A.t, B.t) >= 0.8 && contido(A.r, B.r) >= 0.6;
  });
}
// O fato de uma questão como o app a guarda.
export const fatoGuardado = (q) => (q.formato === "ce" ? { pergunta: "", resposta: q.enunciado, trecho: q.trecho || "" } : { pergunta: q.enunciado, resposta: (q.alternativas || [])[q.gabarito] || "", trecho: q.trecho || "" });
const fatoMC = (q) => ({ pergunta: q.enunciado, resposta: q.alternativas[q.gabarito], trecho: q.trecho });
// No C/E, a versão errada de uma afirmação certa cobra o mesmo ponto: compara também a afirmação.
const fatoCE = (x) => ({ pergunta: "", resposta: x.afirmacao, trecho: x.trecho });

// ---------- conferência ----------
const LETRA = /\b(alternativas?|op[çc][ãa]o|op[çc][õo]es|itens?|letras?)\s+["«(]?[A-E]\b(?!\w)/;
const POSICAO = /\b(tod[ao]s|nenhum[ao]?|ambas)\s+(?:(?:[ao]s|d[ao]s)\s+)?(?:(?:alternativas|op[çc][õo]es|respostas)\s+)?(anteriores|acima|abaixo)\b/i;
const SEM_FONTE_VISIVEL = /\b(texto|trecho|conte[úu]do|material)\s+(acima|fornecido|apresentado|base|de apoio)\b|\b(segundo|conforme|de acordo com)\s+o\s+(texto|material|conte[úu]do|autor)\b(?!\s+(d[aoe]|legal|constitucional))/i;

export function defeitoMC(q, { nAlternativas = ALTERNATIVAS_MC } = {}) {
  if (!q || !q.enunciado) return "sem enunciado";
  if (q.alternativas.length !== nAlternativas) return `veio com ${q.alternativas.length} alternativas, e não ${nAlternativas}`;
  if (q.alternativas.some((a) => !a)) return "tem alternativa vazia";
  if (new Set(q.alternativas.map((a) => normalizar(a) || a)).size !== q.alternativas.length) return "tem alternativas iguais";
  if (!q.corretas.length) return "veio sem gabarito";
  if (q.corretas.length > 1) return "marcou mais de uma alternativa como correta";
  if (q.alternativas.some((a) => POSICAO.test(a) || LETRA.test(a))) return "uma alternativa depende da posição das outras";
  if (SEM_FONTE_VISIVEL.test(q.enunciado)) return "o enunciado depende de um texto que não aparece";
  return "";
}
export function defeitoCE(x) {
  if (!x || !x.afirmacao) return "sem afirmação";
  if (x.certo === null) return "veio sem gabarito";
  if (/\?\s*$/.test(x.afirmacao)) return "é pergunta, e não afirmação";
  if (!x.justificativa) return "veio sem justificativa";
  if (SEM_FONTE_VISIVEL.test(x.afirmacao)) return "a afirmação depende de um texto que não aparece";
  return "";
}

// Alternativa correta visivelmente mais longa que as erradas (auditoria §4.3).
// Calibrado nos 106 itens da auditoria: >= 25% acima da maior errada E >= 20 caracteres de diferença
// (sinaliza 21/106 e evita falsos positivos em alternativas curtas). Só se aplica a múltipla escolha.
export const LIMIAR_RELATIVO_CORRETA = 0.25;
export const MIN_DIFERENCA_CORRETA = 20;
const tamanhoLimpo = (t) => limparAlternativa(t).replace(/\s+/g, " ").trim().length;
export function corretaMaisLonga(q) {
  if (!q || !Array.isArray(q.alternativas) || !Number.isInteger(q.gabarito)) return false;
  const c = tamanhoLimpo(q.alternativas[q.gabarito]);
  const erradas = q.alternativas.filter((_, i) => i !== q.gabarito).map(tamanhoLimpo);
  if (!erradas.length) return false;
  const m = Math.max(...erradas);
  if (m <= 0) return false;
  return c >= m * (1 + LIMIAR_RELATIVO_CORRETA) && c - m >= MIN_DIFERENCA_CORRETA;
}

// `brutos`: itens como vieram da IA. `fonte` null = geração sem material (só formato e repetição).
// `jaAceitos`: os da primeira tentativa. `cotas` (C/E): { certo, errado }, o que falta de cada um.
// ---------- nível ----------
// Quantas frases DIFERENTES do conteúdo cada nível PEDE (proposta do gerador, seção 6). O código só
// confere o que a IA declarou: que as regras existem na fonte, literalmente, que não são a mesma frase
// repetida e (múltipla escolha) que nenhuma já vem entregue no enunciado. NÃO confere que a pessoa
// precise mesmo de cada regra para acertar: o nível é pedido, não garantido (teste real, L2 Q1).
export const MIN_REGRAS = { facil: 1, medio: 1, dificil: 2, muito_dificil: 3, avancada: 3 };
// Regra «entregue»: o enunciado já diz o que ela diz, e a pessoa não precisa sabê-la. Exige as duas
// coisas: 60% das palavras da regra no enunciado E uma oração dela (4 palavras ou mais) inteira lá.
// Só a fração barraria caso que descreve os fatos da regra («vício aparente»); só a oração, frases curtas.
// Caso real: «Sabendo que a contagem do prazo decadencial inicia-se a partir da entrega efetiva do bem».
export function regraNoEnunciado(regra, enunciado) {
  const E = new Set(radicais(enunciado));
  const R = [...new Set(radicais(regra))];
  if (!E.size || R.length < 4 || R.filter((x) => E.has(x)).length / R.length < 0.6) return false;
  return String(regra).split(/[;:,]|\bou\b|\s[-–]\s/)
    .map((c) => [...new Set(radicais(c))]).filter((c) => c.length >= 4)
    .some((c) => c.every((x) => E.has(x)));
}
export function regrasDistintas(regras, fonte, enunciado = "") {
  const ok = [];
  for (const r of regras || []) {
    if (!trechoLiteral(r, fonte)) continue;
    if (enunciado && regraNoEnunciado(r, enunciado)) continue;
    const c = compacto(r);
    if (ok.some((o) => o.includes(c) || c.includes(o))) continue;
    ok.push(c);
  }
  return ok.length;
}
// ---------- cópia de questão do material ----------
// Gerar é escrever questão NOVA. Se o enunciado repete o material (70% dos trechos de 6 palavras) E duas
// ou mais alternativas também estão lá, é uma questão de prova copiada, não gerada.
const palavrasDe = (t) => normalizar(t).split(" ").filter(Boolean);
export function copiaDoMaterial(q, fonte) {
  const E = palavrasDe(q.enunciado);
  if (E.length < 10) return false;
  const F = " " + palavrasDe(fonte).join(" ") + " ";
  let tem = 0, tot = 0;
  for (let i = 0; i + 6 <= E.length; i++) { tot++; if (F.includes(" " + E.slice(i, i + 6).join(" ") + " ")) tem++; }
  if (tem / tot < 0.7) return false;
  return q.alternativas.filter((a) => { const w = palavrasDe(a); return w.length >= 4 && F.includes(" " + w.join(" ") + " "); }).length >= 2;
}

// Devolve { aceitos, extras, descartados: [{ tipo, motivo }] }.
// Quando `planoModalidades` é fornecido, cada item na posição `i` da resposta recebe sua modalidade
// atribuída pelo app ANTES de qualquer filtragem (evitando deslocamento quando itens anteriores caem).
// Verificação estrutural por código existe apenas para `interpretativa` e `jurisprudencial`;
// `lei_seca`, `caso`, `comparativa` e `conceitual` são orientações de geração sem descarte heurístico.
export function conferirItens(brutos, {
  formato = "mc", fonte = null, n = Infinity, jaAceitos = [], existentes = [], cotas = null,
  dificuldade = "medio", nAlternativas = ALTERNATIVAS_MC, planoModalidades = null,
} = {}) {
  const precisa = MIN_REGRAS[normalizarDificuldade(dificuldade)] || 1;
  const ce = formato === "ce";
  const validos = [], descartados = [];
  const fora = (tipo, motivo) => descartados.push({ tipo, motivo });
  const fato = ce ? fatoCE : fatoMC;
  const listaBrutos = Array.isArray(brutos) ? brutos : [];
  for (let i = 0; i < listaBrutos.length; i++) {
    const b = listaBrutos[i];
    const itemPlano = Array.isArray(planoModalidades) ? planoModalidades[i] : null;
    const modAtribuida = typeof itemPlano === "string" ? itemPlano : (itemPlano && itemPlano.modalidade) || null;
    const q = ce ? lerItemCE(b) : lerQuestao(b);
    const d = ce ? defeitoCE(q) : defeitoMC(q, { nAlternativas });
    if (d) { fora("formato", d); continue; }
    if (!ce && corretaMaisLonga(q)) { fora("tamanho", "a alternativa correta ficou muito mais longa que as erradas"); continue; }
    let afirma = "";
    const sinais = [];
    if (fonte !== null) {
      // No item errado, a afirmação traz o erro de propósito: o apoio é da justificativa.
      afirma = ce ? (q.certo ? q.afirmacao + " " + q.justificativa : q.justificativa) : q.enunciado + " " + q.alternativas[q.gabarito] + " " + q.justificativa;
      sinais.push(...sinaisDeApoio(q.trecho, afirma, fonte));
      if (!ce && copiaDoMaterial(q, fonte)) { fora("copia", "copia uma questão que já está no material"); continue; }
    }
    // Modalidade: orientação de geração. Interpretativa sem trecho e jurisprudencial sem precedente viram
    // sinal para a revisão da IA (antes derrubavam a questão e bloqueavam a jurisprudencial).
    if (modAtribuida === "interpretativa" && fonte !== null && !temTrechoInterpretavel(ce ? q.afirmacao : q.enunciado, fonte, { ce, trechoLiteralFn: trechoLiteral })) {
      sinais.push("pedida como interpretativa, mas o enunciado não traz um trecho para interpretar");
    } else if (modAtribuida === "jurisprudencial") {
      if (!temJurisprudencia(`${q.trecho} ${afirma} ${ce ? q.afirmacao : q.enunciado}`)) sinais.push("pedida como jurisprudencial, mas não cita precedente nem súmula");
      const jFora = fonte !== null ? jurisprudenciaForaDaFonte(afirma, fonte) : [];
      if (jFora.length) sinais.push(`cita ${jFora.join(", ")}, que o material não traz: confira se está certo`);
    }
    if (sinais.length) q.sinais = sinais;
    const igual = [...jaAceitos, ...validos].map((x) => repeteItem(fato(q), fato(x))).find(Boolean);
    if (igual) { fora("repeticao", igual); continue; }
    if (jaExiste(fato(q), existentes)) { fora("repeticao", "repete uma questão que já existe"); continue; }
    // Justificativa que cita letra: antes era APAGADA (B1). Agora a letra é reescrita no embaralhamento.
    if (modAtribuida) {
      q.modalidadePedido = modAtribuida;
      q.modalidadeVerificada = MODALIDADES_VERIFICAVEIS.has(modAtribuida);
    }
    validos.push(q);
  }
  const cons = consolidarLote(validos, { formato, n, cotas, registrarEquilibrio: true });
  return { aceitos: cons.aceitos, extras: cons.extras, descartados: [...descartados, ...cons.descartados] };
}

// Embaralha as alternativas e acompanha a correta, o porquê de cada uma e as letras citadas nos textos
// («a alternativa B está errada» passa a dizer a letra nova). `sorteio` injetável para teste.
export function embaralhar(q, sorteio = Math.random) {
  const ordem = q.alternativas.map((_, i) => i);
  for (let i = ordem.length - 1; i > 0; i--) { const j = Math.floor(sorteio() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  const letras = (t) => trocarLetras(t, ordem);
  const porques = Array.isArray(q.porques) && q.porques.length === q.alternativas.length ? ordem.map((i) => letras(q.porques[i])) : q.porques;
  return {
    ...q, alternativas: ordem.map((i) => q.alternativas[i]), gabarito: ordem.indexOf(q.gabarito),
    ...(q.justificativa ? { justificativa: letras(q.justificativa) } : {}),
    ...(porques ? { porques } : {}),
  };
}
// «alternativa A», «letra (b)», «as alternativas A e C», «item D»: troca a letra antiga pela nova.
// `ordem[novo] = antigo`. Só letras dentro do número de alternativas, só depois de uma dessas palavras.
const LETRAS = "ABCDE";
export function trocarLetras(texto, ordem) {
  const t = String(texto || "");
  if (!t || !Array.isArray(ordem)) return t;
  const nova = (l) => { const ant = LETRAS.indexOf(l.toUpperCase()); const n = ordem.indexOf(ant); return ant < 0 || n < 0 ? l : (l === l.toUpperCase() ? LETRAS[n] : LETRAS[n].toLowerCase()); };
  // Auditoria F70–F72 (L5): minúscula só conta como letra seguida de «)» («alternativa a)»). Antes, «A alternativa a ser
  // marcada» virava «alternativa b ser marcada» (o artigo «a» lido como a letra A).
  return t.replace(/\b([Aa]lternativas?|[Oo]p[çc][ãa]o|[Oo]p[çc][õo]es|[Ll]etras?|[Ii]tens?|[Aa]ssertivas?)((?:\s*(?:,|e|ou)?\s*["«(]?(?:[A-E]\b|[a-e](?=\)))[»")]?)+)/g, (m, palavra, resto) =>
    palavra + resto.replace(/([A-E])\b|([a-e])(?=\))/g, (x, L1, l2) => { const l = L1 || l2; return LETRAS.indexOf(l.toUpperCase()) < ordem.length ? nova(l) : l; }));
}

// ---------- lote ----------
// Um LOTE é um pedido da pessoa, ainda que vire várias chamadas (partes do material, artigos).
// Reúne o que cada chamada pediu e descartou, limita a UMA correção no lote inteiro e equilibra
// certos e errados entre as partes.
let lote = null;
const novoLote = () => ({ conferencias: [], correcoes: 0, chamadasTotal: 0, certos: 0, errados: 0 });
export function abrirLote() {
  const antes = lote, meu = novoLote();
  lote = meu;
  return { lote: meu, fechar: () => { lote = antes; } };
}
export const loteAtual = () => lote || novoLote();

// Quantos certos e errados pedir em n: metade de cada; o ímpar vai para o lado que tem menos.
export function cotasCE(n, l = loteAtual(), sorteio = Math.random) {
  let certo = Math.floor(n / 2), errado = Math.floor(n / 2);
  if (n % 2) { if (l.certos < l.errados || (l.certos === l.errados && sorteio() < 0.5)) certo++; else errado++; }
  return { certo, errado };
}

// Repetição ENTRE partes do lote: cada chamada só vê os próprios itens.
export function tirarRepetidos(questoes) {
  const aceitos = [], descartados = [];
  for (const q of questoes) {
    const fato = (x) => (x.formato === "ce" ? { pergunta: "", resposta: x.enunciado, trecho: x.trecho } : fatoMC(x));
    const igual = aceitos.map((x) => repeteItem(fato(q), fato(x))).find(Boolean);
    if (igual) descartados.push({ tipo: "repeticao", motivo: igual }); else aceitos.push(q);
  }
  return { aceitos, descartados };
}

const pl = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
export function resumoDescartesQ(descartados) {
  const k = (t) => descartados.filter((d) => d.tipo === t).length;
  const p = [];
  if (k("formato")) p.push(pl(k("formato"), "com defeito de formato ou de gabarito", "com defeito de formato ou de gabarito"));
  if (k("tamanho")) p.push(pl(k("tamanho"), "com a alternativa correta muito mais longa que as erradas", "com a alternativa correta muito mais longa que as erradas"));
  if (k("fonte")) p.push(`${k("fonte")} com citação ou norma que não está na fonte`);
  if (k("repeticao")) p.push(pl(k("repeticao"), "repetida", "repetidas"));
  if (k("equilibrio")) p.push(`${k("equilibrio")} para manter o equilíbrio entre certos e errados`);
  if (k("nivel")) p.push(pl(k("nivel"), "sem as regras que o nível pede", "sem as regras que o nível pede"));
  if (k("modalidade")) p.push(pl(k("modalidade"), "fora da modalidade pedida", "fora da modalidade pedida"));
  if (k("copia")) p.push(pl(k("copia"), "copiada de questão que já está no material", "copiadas de questão que já está no material"));
  if (k("numero")) p.push(pl(k("numero"), "que dependia de número de artigo, prazo ou percentual", "que dependiam de número de artigo, prazo ou percentual"));
  if (k("revisao_cega")) p.push(pl(k("revisao_cega"), "substituída após revisão cruzada heurística", "substituídas após revisão cruzada heurística"));
  if (k("revisao")) p.push(pl(k("revisao"), "refeita porque a revisão da IA achou erro sem conserto", "refeitas porque a revisão da IA achou erro sem conserto"));
  return p.join("; ");
}

// O que o código checou e o que NÃO checou, gravado em cada questão e no lote. A citação existir na
// fonte não prova que ela sustente o gabarito: o teste com IA real trouxe um caso assim.
export const checagemFeita = (comFonte, { modalidadePedido = null } = {}) => ({
  formato: "verificado", citacaoNaFonte: comFonte ? "verificado" : "não se aplica (sem material)",
  citacaoSustentaGabarito: "não verificado", merito: "não verificado",
  ...(modalidadePedido ? { modalidade: MODALIDADES_VERIFICAVEIS.has(modalidadePedido) ? "verificado_estrutural" : "orientacao" } : {}),
});
export const limiteChecagem = (comFonte = true, revisada = false) => (revisada
  ? "Passou por filtros de formato, repetição e extensão das alternativas, e a revisão da IA confere o gabarito e a correção jurídica. A IA também erra: na dúvida, pergunte."
  : comFonte
  ? "A checagem automática aplica filtros de formato, repetição e extensão das alternativas e verifica a presença da citação na fonte. Ela não confirma o mérito, que a citação sustente o gabarito, a correção jurídica nem o nível pedido."
  : "A checagem automática aplica filtros de formato, repetição e extensão das alternativas. Ela não confirma o mérito, o gabarito, a correção jurídica nem o nível pedido.");

// Totais do lote (registro técnico): modelo(s) que responderam, o primeiro da escada, tempo e tokens.
export function registroDoLote(conferencias) {
  const ch = conferencias.flatMap((c) => c.chamadas || []);
  const soma = (k) => ch.reduce((s, c) => s + (c[k] || 0), 0);
  const modelos = [...new Set(ch.map((c) => c.modelo).filter(Boolean))];
  const pedido = (conferencias.find((c) => c.modeloPedido) || {}).modeloPedido || "";
  const revCega = [...conferencias].reverse().find((c) => c && c.revisaoCega)?.revisaoCega || null;
  // Revisão da IA que corrige (Onda 2): soma as rodadas do lote.
  const revs = conferencias.map((c) => c && c.revisaoIA).filter(Boolean);
  const revisaoIA = revs.length ? revs.reduce((a, r) => ({
    executada: a.executada || !!r.executada,
    confirmadas: a.confirmadas + (r.confirmadas || 0), corrigidas: a.corrigidas + (r.corrigidas || 0),
    descartadas: a.descartadas + (r.descartadas || 0), naoRevisadas: a.naoRevisadas + (r.naoRevisadas || 0),
  }), { executada: false, confirmadas: 0, corrigidas: 0, descartadas: 0, naoRevisadas: 0 }) : null;
  return {
    checagem: checagemFeita(conferencias.length > 0 && conferencias.every((c) => c.comFonte)),
    modeloPedido: pedido, modelos, trocou: !!pedido && modelos.some((m) => m !== pedido),
    pedidosIA: ch.length, correcoes: conferencias.filter((c) => c.corrigiu).length,
    ms: soma("ms"), entrada: soma("entrada"), saida: soma("saida"),
    ...(revCega ? { revisaoCega: revCega } : {}),
    ...(revisaoIA ? { revisaoIA } : {}),
  };
}

// O que fazer com o lote: gravar direto (ok) ou perguntar antes. `ultimas`: as conferências da última
// rodada (a pessoa pode ter tentado de novo): a falha que vale é a dela.
export function avaliarQuestoes({ itens, conferencias = [], ultimas = conferencias, descartadosEntrePartes = [], falha = null, rodadas = 1 }, pedidos, formato = "mc", dificuldade = "medio") {
  const descartados = [...conferencias.flatMap((c) => c.descartados || []), ...descartadosEntrePartes];
  let prontas = itens;
  if (formato === "ce" && rodadas > 1) { // duas rodadas somadas: nenhum lado passa da metade
    const resta = [Math.ceil(pedidos / 2), Math.ceil(pedidos / 2)];
    prontas = itens.filter((q) => resta[q.gabarito ? 1 : 0]-- > 0);
  }
  const paraCriar = prontas.slice(0, pedidos);
  const falhaEfetiva = falha || ultimas.map((c) => c.falha).find(Boolean) || null;
  return {
    questoes: true, formato, pedidos, dificuldade, paraCriar,
    ok: paraCriar.length >= pedidos && !falhaEfetiva,
    descartes: resumoDescartesQ(descartados),
    falha: falhaEfetiva,
    motivo: conferencias.map((c) => c.motivo).find(Boolean) || "",
    registro: registroDoLote(conferencias),
  };
}

// ---------- regra D5 ----------
// Tira nome de banca e ano de prova dos RÓTULOS enviados à IA (tópico, foco,
// contexto). Não mexe no conteúdo do material. `nomes`: a banca do
// concurso ativo. Órgão não é apagado do tópico: «Regimento Interno da Câmara» é matéria de prova.
const BANCAS = ["cebraspe", "cespe", "fgv", "fcc", "vunesp", "cesgranrio", "ibfc", "idecan", "quadrix", "iades", "consulplan", "fundatec", "ibade", "instituto aocp", "aocp", "funrio", "fepese", "nucepe", "objetiva concursos"];
const escaparRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function semBanca(texto, nomes = []) {
  const lista = [...nomes.map((x) => String(x || "").trim()).filter((x) => x.length >= 3 && !/^(a definir|pr[óo]pria|outr[ao]s?|nenhuma|n[ãa]o\b.*)$/i.test(x)), ...BANCAS].sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![\\p{L}\\d])(?:(?:no )?estilo (?:d[aeo] )?)?(?:(?:d?a )?banca |d[aeo] )?(?:${lista.map(escaparRe).join("|")})(?![\\p{L}\\d])(?:\\s*\\((?:19|20)\\d{2}\\)|\\s*[-/–]?\\s*(?:19|20)\\d{2}\\b)?`, "giu");
  return String(texto || "").replace(re, " ").replace(/\(\s*\)/g, " ").replace(/\s{2,}/g, " ").replace(/^[\s·,;:–-]+|[\s·,;:–-]+$/g, "");
}

// ---------- o que dizer do lote ----------
// Sem nome de modelo na tela: ele fica só no registro técnico (q.geracao.lote).
export const avisoTroca = (r) => (r && r.trocou ? "Houve troca automática da IA, porque a primeira opção não respondeu." : "");
const comFonteNoLote = (r) => !r.checagem || r.checagem.citacaoNaFonte === "verificado";
export function situacaoLote(r) {
  if (!r) return "";
  const fim = r.questoes < r.pedidas ? `Geração concluída em parte: ${r.questoes} de ${r.pedidas}.` : "Geração concluída.";
  const cob = r.cobertura ? coberturaLote(r.cobertura, r.questoesRetiradas) : partesLidas(r.partes);
  return [fim, cob, avisoTroca(r), limiteChecagem(comFonteNoLote(r), !!(r.revisaoIA && r.revisaoIA.executada))].filter(Boolean).join(" ");
}
// Texto transparente sobre o que a IA recebeu (P45): nunca afirma "texto inteiro" ou "material inteiro"
// quando houve remoção de sumário, retirada de questões de prova reconhecidas ou corte por seleção.
export function coberturaLote(cob, questoesRetiradasFallback = false) {
  if (!cob) return "";
  const retirouQ = Boolean(cob.retirouQuestoes || questoesRetiradasFallback);
  const retirouS = Boolean(cob.retirouSumario);
  const ressalvas = [];
  if (retirouS) ressalvas.push("sem o sumário");
  if (retirouQ) ressalvas.push("sem as questões de prova reconhecidas");
  const sufixo = ressalvas.length ? ` (${ressalvas.join(" e ")})` : "";
  if (cob.modoCobertura === "multi") {
    const usadas = cob.fontesUsadas || 0;
    const total = cob.fontesTotal || usadas;
    if (total > usadas && Array.isArray(cob.fontesFora) && cob.fontesFora.length) {
      const fora = cob.fontesFora.slice(0, 3).join(", ") + (cob.fontesFora.length > 3 ? ` e mais ${cob.fontesFora.length - 3}` : "");
      return `Fontes usadas: ${usadas} de ${total} (fora deste lote: ${fora})${sufixo}.`;
    }
    return `Foi usada toda a teoria aproveitável das ${total} fontes selecionadas${sufixo}.`;
  }
  if (cob.modoCobertura === "capitulos") {
    const nomes = Array.isArray(cob.nomesSecoes) ? cob.nomesSecoes.filter(Boolean) : [];
    const lista = nomes.length
      ? `: ${nomes.slice(0, 3).join(", ")}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ""}`
      : "";
    const foraNomes = Array.isArray(cob.nomesSecoesFora) ? cob.nomesSecoesFora.filter(Boolean) : [];
    const notas = [];
    if (cob.cortouCapitulo) {
      notas.push(cob.secoesUsadas === 1 ? "trecho principal do capítulo" : "trechos principais dos capítulos incluídos");
    }
    if (foraNomes.length) {
      notas.push(`fora deste lote por limite de tamanho: ${foraNomes.slice(0, 3).join(", ")}${foraNomes.length > 3 ? ` e mais ${foraNomes.length - 3}` : ""}`);
    }
    const detalheCap = notas.length ? ` (${notas.join("; ")})` : "";
    return `As questões saíram de ${cob.secoesUsadas} de ${cob.totalSecoes} capítulos${lista}${detalheCap}${sufixo}.`;
  }
  if (cob.modoCobertura === "amostra") {
    return `As questões saíram de ${cob.secoesUsadas} trechos espalhados do material (amostra, não o material inteiro)${sufixo}.`;
  }
  return `Foi usada toda a teoria aproveitável deste escopo${sufixo}.`;
}
// Conteúdo maior que um pedido: quantas partes foram lidas e por quê. Nada some sem aviso.
export function partesLidas(partes) {
  const p = (Array.isArray(partes) ? partes : []).filter((x) => x && x.total > 1);
  if (!p.length) return "";
  const total = p.reduce((a, x) => a + x.total, 0), lidas = p.reduce((a, x) => a + x.usadas.length, 0);
  if (lidas >= total) return `O conteúdo foi lido inteiro (${total} partes).`;
  const um = lidas === 1, porque = p.some((x) => x.porTopico) ? (um ? "a que mais fala do tópico" : "as que mais falam do tópico") : (um ? "entre as menos usadas" : "espalhadas");
  return `As questões saíram de ${lidas} das ${total} partes do conteúdo (${porque}); as outras ficam para os próximos lotes.`;
}
export function resumoRevisaoCegaLote(rc) {
  if (!rc) return "";
  const executada = rc.chamadaExecutada !== undefined ? Boolean(rc.chamadaExecutada) : Boolean(rc.executada);
  if (!executada) return "Revisão cruzada heurística não foi executada nesta geração.";
  const validos = rc.pareceresValidos !== undefined ? rc.pareceresValidos : rc.revisadas;
  if (!validos) {
    return "Revisão cruzada heurística executada sem pareceres válidos aproveitáveis (questões mantidas como não revisadas; concordância entre IAs não comprova correção jurídica).";
  }
  const partes = [];
  if (rc.substituidas > 0) partes.push(pl(rc.substituidas, "substituída por reserva", "substituídas por reservas"));
  if (rc.sinalizadas > 0) partes.push(pl(rc.sinalizadas, "sinalizada para conferência", "sinalizadas para conferência"));
  if (rc.naoRevisadas > 0) partes.push(pl(rc.naoRevisadas, "não revisada", "não revisadas"));
  const detalhe = partes.length ? `: ${partes.join(", ")}` : " concluída";
  return `Revisão cruzada heurística${detalhe} (concordância entre IAs não comprova correção jurídica).`;
}
export function resumoTooltipLote(r) {
  if (!r) return "Ver detalhes desta geração.";
  const cob = r.cobertura;
  if (!cob) return "Ver detalhes desta geração.";
  if (cob.modoCobertura === "capitulos") {
    const u = cob.secoesUsadas || 0;
    const t = cob.totalSecoes || u;
    const fora = cob.secoesFora || (Array.isArray(cob.nomesSecoesFora) ? cob.nomesSecoesFora.length : 0);
    const notas = [];
    if (cob.cortouCapitulo) notas.push(u === 1 ? "trecho reduzido" : "incluídos reduzidos");
    if (fora > 0) notas.push(`${fora} fora por limite`);
    const det = notas.length ? ` (${notas.join("; ")})` : "";
    return `${u} de ${t} capítulos${det}. Clique para detalhes.`;
  }
  if (cob.modoCobertura === "multi") {
    const u = cob.fontesUsadas || 0;
    const t = cob.fontesTotal || u;
    return `Fontes usadas: ${u} de ${t}. Clique para detalhes.`;
  }
  if (cob.modoCobertura === "amostra") {
    return `Amostra de ${cob.secoesUsadas || 0} trechos do material. Clique para detalhes.`;
  }
  const retirouQ = Boolean(cob.retirouQuestoes || r.questoesRetiradas);
  return `Teoria aproveitável do escopo${retirouQ ? " (sem questões de prova)" : ""}. Clique para detalhes.`;
}
export function blocosDetalheLote(r) {
  if (!r) return [];
  const s = Math.max(1, Math.round(r.ms / 1000));
  const cob = r.cobertura ? coberturaLote(r.cobertura, r.questoesRetiradas) : partesLidas(r.partes);
  const cobTxt = [cob, !r.cobertura && r.questoesRetiradas ? "As questões de prova reconhecidas no material não foram enviadas à IA." : ""].filter(Boolean).join(" ");
  const revTxt = r.revisaoIA
    ? [resumoRevisaoIA(r.revisaoIA), limiteChecagem(comFonteNoLote(r), !!r.revisaoIA.executada)].filter(Boolean).join(" ")
    : [resumoRevisaoCegaLote(r.revisaoCega), limiteChecagem(comFonteNoLote(r)), "Em caso de dúvida, confira o gabarito na fonte."].filter(Boolean).join(" ");
  const gerTxt = [avisoTroca(r), `${pl(r.pedidosIA, "resposta", "respostas")} da IA, ${s} s.`].filter(Boolean).join(" ");
  return [
    cobTxt ? { rotulo: "Cobertura", texto: cobTxt } : null,
    revTxt ? { rotulo: "Revisão", texto: revTxt } : null,
    gerTxt ? { rotulo: "Geração", texto: gerTxt } : null,
  ].filter(Boolean);
}
export function detalheLote(r) {
  if (!r) return "";
  const s = Math.max(1, Math.round(r.ms / 1000));
  const cob = r.cobertura ? coberturaLote(r.cobertura, r.questoesRetiradas) : partesLidas(r.partes);
  const troca = avisoTroca(r);
  const lim = limiteChecagem(comFonteNoLote(r), !!(r.revisaoIA && r.revisaoIA.executada));
  const rev = r.revisaoIA ? resumoRevisaoIA(r.revisaoIA) : resumoRevisaoCegaLote(r.revisaoCega);
  return [
    cob,
    troca,
    `${pl(r.pedidosIA, "resposta", "respostas")} da IA, ${s} s.`,
    !r.cobertura && r.questoesRetiradas ? "As questões de prova reconhecidas no material não foram enviadas à IA." : "",
    rev,
    lim,
    "Em caso de dúvida, confira o gabarito na fonte.",
  ].filter(Boolean).join(" ");
}
// Tema digitado pela pessoa, sem a banca. "" quando, tirada a banca, não sobra matéria («questões da
// FGV»): quem chama pede o assunto, e NUNCA volta ao texto original, que levaria a banca à IA.
const SEM_MATERIA = /^(quest(ao|oes)|ite(m|ns)|provas?|simulados?|concursos?|bancas?|estilo|nivel|modelo|tipo|cobranca|sobre|para|como|com|por|que|das?|dos?|de|em|n[ao]s?|e|a|o|as|os|um|uma|certo|errado|multipla|escolha|\d+)$/;
export function temaSemBanca(texto, nomes = []) {
  const t = semBanca(texto, nomes);
  return normalizar(t).split(" ").some((w) => w && !SEM_MATERIA.test(w)) ? t : "";
}

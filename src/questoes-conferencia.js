// CONFERÊNCIA ESTRUTURAL das questões geradas pela IA (múltipla escolha e Certo/Errado), sem
// chamada extra. É obrigatória: o que não passa não é gravado, e a falta é dita a quem pediu.
//
// O que ela garante: formato, uma só alternativa marcada como correta, alternativas distintas,
// trecho de apoio presente na fonte, nenhum artigo/súmula/lei que a fonte não traga, nenhuma
// repetição no lote, quantidade e (no C/E) equilíbrio entre certos e errados.
// O que ela NÃO garante: que o gabarito esteja certo no mérito, que nenhuma outra alternativa seja
// defensável, nem que o nível pedido tenha sido atingido. Por isso nada aqui se chama «conferida».
// Puro: usado pelo ia-provider, pelo store e pelos testes.
import { normalizar, radicais, jaccard, contido } from "./flashcards-fonte.js";
import { normalizarDificuldade } from "./niveis.js";

export const ALTERNATIVAS_MC = 4;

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
  let corretas;
  if (objetos) corretas = brutas.map((a, i) => (a && (a.certa === true || a.certa === "true") ? i : -1)).filter((i) => i >= 0);
  else { const i = lerIndice(q.correta, brutas.length); corretas = i === null ? [] : [i]; }
  return {
    enunciado: String(q.enunciado || "").trim(), alternativas, corretas,
    gabarito: corretas.length === 1 ? corretas[0] : null,
    trecho: String(q.trecho || "").trim(), justificativa: String(q.justificativa || "").trim(), regras: lerRegras(q.regras),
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
// A fonte costuma trazer o número solto («Art. 26» vira «26.» no PDF): basta o número constar nela.
export function normasForaDaFonte(texto, fonte) {
  const nums = new Set((String(fonte || "").replace(/(\d)\.(?=\d{3}\b)/g, "$1").match(/\d+/g) || []));
  return [...normas(texto)].filter((x) => !nums.has(x.replace(/\D/g, "")));
}

// Motivo de falta de apoio, ou "". `texto` é o que a questão afirma como verdadeiro.
function semApoio(trecho, texto, fonte) {
  if (!trecho) return "não indicou o trecho de apoio";
  if (!trechoLiteral(trecho, fonte)) return "o trecho de apoio não está na fonte";
  const fora = normasForaDaFonte(texto, fonte);
  if (fora.length) return `cita ${fora.join(", ")}, que a fonte não traz`;
  const a = radicais(trecho), b = radicais(texto);
  if (a.length >= 3 && b.length >= 3 && contido(a, b) < 0.2) return "o trecho de apoio trata de outro ponto";
  return "";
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

// Devolve { aceitos, descartados: [{ tipo, motivo }] }.
export function conferirItens(brutos, { formato = "mc", fonte = null, n = Infinity, jaAceitos = [], existentes = [], cotas = null, dificuldade = "medio" } = {}) {
  const precisa = MIN_REGRAS[normalizarDificuldade(dificuldade)] || 1;
  const ce = formato === "ce";
  const aceitos = [], descartados = [];
  const fora = (tipo, motivo) => descartados.push({ tipo, motivo });
  const fato = ce ? fatoCE : fatoMC;
  const resta = cotas ? { ...cotas } : null;
  for (const b of Array.isArray(brutos) ? brutos : []) {
    const q = ce ? lerItemCE(b) : lerQuestao(b);
    const d = ce ? defeitoCE(q) : defeitoMC(q);
    if (d) { fora("formato", d); continue; }
    if (fonte !== null) {
      // No item errado, a afirmação traz o erro de propósito: o apoio é da justificativa.
      const afirma = ce ? (q.certo ? q.afirmacao + " " + q.justificativa : q.justificativa) : q.enunciado + " " + q.alternativas[q.gabarito] + " " + q.justificativa;
      const s = semApoio(q.trecho, afirma, fonte);
      if (s) { fora("fonte", s); continue; }
      if (!ce && copiaDoMaterial(q, fonte)) { fora("copia", "copia uma questão que já está no material"); continue; }
      if (precisa > 1) {
        // No C/E a afirmação É a regra, por natureza: lá não se aplica a regra entregue no enunciado.
        const tem = regrasDistintas(q.regras, fonte, ce ? "" : q.enunciado);
        if (tem < precisa) { fora("nivel", `o nível pedido combina ${precisa} pontos do conteúdo e a questão declara ${tem} que a pessoa precise saber`); continue; }
      }
    }
    const igual = [...jaAceitos, ...aceitos].map((x) => repeteItem(fato(q), fato(x))).find(Boolean);
    if (igual) { fora("repeticao", igual); continue; }
    if (jaExiste(fato(q), existentes)) { fora("repeticao", "repete uma questão que já existe"); continue; }
    if (aceitos.length >= n) continue; // veio a mais: não é defeito
    if (resta) {
      const lado = q.certo ? "certo" : "errado";
      if (!resta[lado]) { fora("equilibrio", `passou da quantidade de itens ${q.certo ? "certos" : "errados"}`); continue; }
      resta[lado]--;
    }
    // Justificativa que cita letra ficaria falsa depois de embaralhar.
    if (!ce && LETRA.test(q.justificativa)) q.justificativa = "";
    aceitos.push(q);
  }
  return { aceitos, descartados };
}

// Embaralha as alternativas e acompanha a correta. `sorteio` injetável para teste.
export function embaralhar(q, sorteio = Math.random) {
  const ordem = q.alternativas.map((_, i) => i);
  for (let i = ordem.length - 1; i > 0; i--) { const j = Math.floor(sorteio() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  return { ...q, alternativas: ordem.map((i) => q.alternativas[i]), gabarito: ordem.indexOf(q.gabarito) };
}

// ---------- lote ----------
// Um LOTE é um pedido da pessoa, ainda que vire várias chamadas (partes do material, artigos).
// Reúne o que cada chamada pediu e descartou, limita a UMA correção no lote inteiro e equilibra
// certos e errados entre as partes.
let lote = null;
const novoLote = () => ({ conferencias: [], correcoes: 0, certos: 0, errados: 0 });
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
  if (k("fonte")) p.push(`${k("fonte")} com citação ou norma que não está na fonte`);
  if (k("repeticao")) p.push(pl(k("repeticao"), "repetida", "repetidas"));
  if (k("equilibrio")) p.push(`${k("equilibrio")} para manter o equilíbrio entre certos e errados`);
  if (k("nivel")) p.push(pl(k("nivel"), "sem as regras que o nível pede", "sem as regras que o nível pede"));
  if (k("copia")) p.push(pl(k("copia"), "copiada de questão que já está no material", "copiadas de questão que já está no material"));
  if (k("numero")) p.push(pl(k("numero"), "que dependia de número de artigo, prazo ou percentual", "que dependiam de número de artigo, prazo ou percentual"));
  return p.join("; ");
}

// O que o código checou e o que NÃO checou, gravado em cada questão e no lote. A citação existir na
// fonte não prova que ela sustente o gabarito: o teste com IA real trouxe um caso assim.
export const checagemFeita = (comFonte) => ({
  formato: "verificado", citacaoNaFonte: comFonte ? "verificado" : "não se aplica (sem material)",
  citacaoSustentaGabarito: "não verificado", merito: "não verificado",
});
export const limiteChecagem = (comFonte = true) => (comFonte
  ? "A checagem automática vê só o formato e se a citação existe na fonte. Ela não confirma que a citação sustente o gabarito, nem que a questão tenha o nível pedido."
  : "A checagem automática vê só o formato. Ela não confirma o gabarito nem o nível.");

// Totais do lote (registro técnico): modelo(s) que responderam, o configurado, tempo, tokens e custo estimado.
export function registroDoLote(conferencias) {
  const ch = conferencias.flatMap((c) => c.chamadas || []);
  const soma = (k) => ch.reduce((s, c) => s + (c[k] || 0), 0);
  const modelos = [...new Set(ch.map((c) => c.modelo).filter(Boolean))];
  const pedido = (conferencias.find((c) => c.modeloPedido) || {}).modeloPedido || "";
  return {
    checagem: checagemFeita(conferencias.length > 0 && conferencias.every((c) => c.comFonte)),
    modeloPedido: pedido, modelos, trocou: !!pedido && modelos.some((m) => m !== pedido),
    pedidosIA: ch.length, correcoes: conferencias.filter((c) => c.corrigiu).length,
    ms: soma("ms"), entrada: soma("entrada"), saida: soma("saida"), usd: Math.round(soma("usd") * 1e6) / 1e6,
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
  return {
    questoes: true, formato, pedidos, dificuldade, paraCriar,
    ok: paraCriar.length >= pedidos,
    descartes: resumoDescartesQ(descartados),
    falha: falha || ultimas.map((c) => c.falha).find(Boolean) || null,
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
  return [fim, partesLidas(r.partes), avisoTroca(r), limiteChecagem(comFonteNoLote(r))].filter(Boolean).join(" ");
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
export function detalheLote(r) {
  if (!r) return "";
  const s = Math.max(1, Math.round(r.ms / 1000));
  const custo = r.usd ? `custo estimado de US$ ${r.usd.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} (sem cobrança na chave gratuita)` : "sem custo por uso";
  return `${pl(r.pedidosIA, "resposta", "respostas")} da IA, ${s} s, ${custo}.${r.questoesRetiradas ? " As questões de prova reconhecidas no material não foram enviadas à IA." : ""} Em caso de dúvida, confira o gabarito na fonte.`;
}
// Tema digitado pela pessoa, sem a banca. "" quando, tirada a banca, não sobra matéria («questões da
// FGV»): quem chama pede o assunto, e NUNCA volta ao texto original, que levaria a banca à IA.
const SEM_MATERIA = /^(quest(ao|oes)|ite(m|ns)|provas?|simulados?|concursos?|bancas?|estilo|nivel|modelo|tipo|cobranca|sobre|para|como|com|por|que|das?|dos?|de|em|n[ao]s?|e|a|o|as|os|um|uma|certo|errado|multipla|escolha|\d+)$/;
export function temaSemBanca(texto, nomes = []) {
  const t = semBanca(texto, nomes);
  return normalizar(t).split(" ").some((w) => w && !SEM_MATERIA.test(w)) ? t : "";
}

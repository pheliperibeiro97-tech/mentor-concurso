// UNIDADES DE RECORDAÇÃO geradas do texto LITERAL (Onda 7, 29/11/2026).
//
// Lei seca não se decora cadastrando cartão a cartão. A partir de um dispositivo (texto literal
// da fonte oficial), o Mentor PROPÕE as unidades e o aluno aceita em lote. Regras:
//   - o texto da lei NUNCA é reescrito e apresentado como lei: cloze, ocultação e pergunta
//     direta mostram trechos literais; a "palavra que muda o sentido" é uma AFIRMAÇÃO MARCADA
//     como alterada, para julgar certo ou errado, e o verso traz o texto literal;
//   - sem IA: tudo sai de regras sobre o texto (prazos, números, "não", "salvo", "somente",
//     "deverá/poderá"…). Rápido, de graça e previsível.
// Cada unidade é um flashcard comum (estímulo e resposta), agendado pelo FSRS.

// Palavras que decidem a questão de prova. O par é o "oposto" usado na afirmação alterada.
const DECISIVAS = [
  ["não", null], ["salvo", "inclusive"], ["exceto", "inclusive"], ["somente", "também"], ["apenas", "também"],
  ["deverá", "poderá"], ["poderá", "deverá"], ["vedado", "permitido"], ["vedada", "permitida"], ["obrigatória", "facultativa"],
  ["facultativa", "obrigatória"], ["independentemente", "dependendo"], ["sempre", "nunca"], ["nunca", "sempre"],
  ["privativa", "concorrente"], ["exclusiva", "concorrente"], ["absoluta", "relativa"], ["relativa", "absoluta"],
];
const NUMEROS_EXTENSO = "um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|quarenta|sessenta|noventa|cento e vinte|cento e oitenta";
const RE_PRAZO = new RegExp(`\\b(?:(?:${NUMEROS_EXTENSO})|\\d+)(?:\\s*\\(\\w+\\))?\\s+(?:dias?(?:\\s+úteis)?|meses|mês|anos?|horas?)\\b`, "gi");
const RE_FRACAO = /\b(?:um|dois)\s+terços?\b|\bmetade\b|\b\d+\/\d+\b|\b\d+%/gi;

// Mesmo rótulo para a afirmação literal e para a alterada (o aviso de que PODE haver palavra
// trocada fica, para ninguém tomar a afirmação como texto de lei).
const rotuloJulgue = (ref, txt) => `Certo ou errado? (afirmação sobre o ${ref}; pode ter uma palavra trocada): «${txt}»`;
const limpa = (t) => String(t || "").replace(/\s+/g, " ").trim();
const corta = (t, n) => (t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t);

// Trechos-alvo (posição e texto) que valem uma lacuna, sem sobreposição.
export function alvosDecisivos(texto) {
  const t = limpa(texto);
  const achados = [];
  const add = (ini, fim, tipo) => { if (!achados.some((a) => ini < a.fim && fim > a.ini)) achados.push({ ini, fim, tipo, texto: t.slice(ini, fim) }); };
  for (const re of [RE_PRAZO, RE_FRACAO]) { re.lastIndex = 0; let m; while ((m = re.exec(t))) add(m.index, m.index + m[0].length, re === RE_PRAZO ? "prazo" : "quantidade"); }
  for (const [p] of DECISIVAS) {
    const re = new RegExp(`(^|[^\\p{L}])(${p})(?=[^\\p{L}]|$)`, "giu");
    let m; while ((m = re.exec(t))) add(m.index + m[1].length, m.index + m[1].length + m[2].length, "palavra");
  }
  return achados.sort((a, b) => a.ini - b.ini);
}

// Gera as unidades. `disp`: { referencia, texto, topicoId?, indicacaoId? }. Devolve
// [{ tipo, frente, verso, gabaritoCerto?, origem }] — prontas para virar flashcards.
export function gerarUnidades(disp, { max = 12 } = {}) {
  const ref = limpa(disp.referencia) || "Dispositivo";
  const t = limpa(disp.texto);
  if (t.length < 20) return [];
  const out = [];
  const alvos = alvosDecisivos(t);
  // 1. Cloze literal: uma lacuna por trecho decisivo (prazos e quantidades primeiro).
  const ordem = [...alvos].sort((a, b) => (a.tipo === "palavra") - (b.tipo === "palavra"));
  for (const a of ordem.slice(0, 5)) {
    const janelaIni = Math.max(0, t.lastIndexOf(". ", a.ini) + 1);
    const pontoFim = t.indexOf(". ", a.fim);
    const janelaFim = pontoFim === -1 ? t.length : pontoFim + 1;
    const frase = t.slice(janelaIni, janelaFim).trim();
    const lac = frase.replace(a.texto, "[ … ]");
    if (lac === frase) continue;
    out.push({ tipo: "cloze", frente: `${ref} — complete: «${corta(lac, 400)}»`, verso: `${a.texto}\n\nTexto literal: «${corta(frase, 600)}»`, origem: "literal" });
  }
  // 2. Ocultação progressiva: o começo à mostra, o resto para lembrar.
  const palavras = t.split(" ");
  if (palavras.length >= 12) {
    const corte = Math.max(4, Math.floor(palavras.length / 3));
    out.push({ tipo: "ocultacao", frente: `${ref} — continue de memória: «${palavras.slice(0, corte).join(" ")} …»`, verso: `«${corta(t, 900)}»`, origem: "literal" });
  }
  // 3. Pergunta direta: prazo e exceção, com a resposta tirada do texto.
  const prazo = alvos.find((a) => a.tipo === "prazo");
  if (prazo) out.push({ tipo: "pergunta", frente: `${ref}: qual é o prazo?`, verso: `${prazo.texto}\n\nTexto literal: «${corta(t, 600)}»`, origem: "literal" });
  const exc = t.match(/\b(salvo|exceto|ressalvad[oa]s?)\b([^.;]{8,220})/i);
  if (exc) out.push({ tipo: "pergunta", frente: `${ref}: qual é a exceção prevista?`, verso: `${exc[1]}${exc[2]}\n\nTexto literal: «${corta(t, 600)}»`, origem: "literal" });
  // 4. Palavra que muda o sentido: afirmação ALTERADA, marcada como tal, para julgar.
  for (const a of alvos.filter((x) => x.tipo === "palavra").slice(0, 2)) {
    const par = DECISIVAS.find(([p]) => p === a.texto.toLowerCase());
    const alterado = par && par[1] === null ? t.slice(0, a.ini) + t.slice(a.fim).replace(/^\s+/, "") : par ? t.slice(0, a.ini) + par[1] + t.slice(a.fim) : null;
    if (!alterado || alterado === t) continue;
    out.push({ tipo: "afirmacao", frente: rotuloJulgue(ref, corta(limpa(alterado), 500)), verso: `ERRADO: a palavra que muda o sentido é «${a.texto}».\n\nTexto literal: «${corta(t, 600)}»`, gabaritoCerto: false, origem: "alterada" });
  }
  // E uma afirmação literal (certa), para não ensinar que "toda afirmação é pegadinha".
  // O RÓTULO é o mesmo das alteradas: um rótulo diferente entregaria a resposta.
  if (out.some((u) => u.tipo === "afirmacao")) out.push({ tipo: "afirmacao", frente: rotuloJulgue(ref, corta(t, 500)), verso: `CERTO: é o texto literal.`, gabaritoCerto: true, origem: "literal" });
  return out.slice(0, max).map((u) => ({ ...u, referencia: ref, topicoId: disp.topicoId || null, indicacaoId: disp.indicacaoId || null }));
}

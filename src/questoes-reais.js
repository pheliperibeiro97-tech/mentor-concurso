import { marcarComplementos } from "./complementos.js";
// QUESTÕES DE PROVA DENTRO DO MATERIAL (regra D5): quem GERA não recebe questão real como fonte, nem
// enunciado, nem alternativas, nem gabarito, nem comentário. Só a teoria segue para a IA.
//
// Reconhece a questão pelas MARCAS que as apostilas usam («Questão 12», banca e ano, alternativas,
// «Gabarito», «Comentário»). O começo costuma ter marca; o FIM, não: o comentário emenda na teoria.
// Por isso o corte é largo, de propósito: vai do começo da questão até o próximo TÍTULO numerado da
// apostila (ou até o fim), e leva junto a teoria que estiver no meio.
// O que ela NÃO garante: REDUZ o envio de questões reais, não o impede em todos os casos. Enunciado
// solto, alternativas sem letras ou comentário sem linguagem de correção podem passar.
// Puro: usado pelo store, por fontes-multi e pelos testes.

// Fica no texto só até o envio (o store a tira): onde houve corte. Um caractere só, de uso privado:
// fatiar o texto em partes nunca a corta ao meio.
export const MARCA = "\uE000";

const BANCAS = "CESPE|CEBRASPE|FGV|VUNESP|FCC|CESGRANRIO|IBFC|IDECAN|QUADRIX|IADES|CONSULPLAN|CONSULPAM|FUNDATEC|IBADE|AOCP|FUNRIO|FEPESE|NUCEPE|FUNDEP|FUMARC|ESAF|FAURGS|UFPR|LDI";
const INICIO = [
  /^QUEST[ÃA]O\s*(N[º°o.]*\s*)?[\d#]/i,
  /^QUEST[ÃA]O\s*[([][^)\]]{2,80}[)\]]\s*[:.–-]?$/i, // «Questão (T. Evidência - TJES/23):»
  /^Q\d{5,}\b/,
  new RegExp(`^[(\\[]?\\d{0,3}\\s*[.)–-]?\\s*[(\\[]?\\s*(?:(?:19|20)\\d{2}\\s*[-/–|]?\\s*)?(?:${BANCAS})\\b(?=.{0,110}(?:19|20)\\d{2}|\\s*[-/–|)\\]])`, "i"),
  new RegExp(`^[(\\[]?(?:19|20)\\d{2}\\s*[-/–|]?\\s*(?:banca\\s*:?\\s*)?(?:${BANCAS})\\b`, "i"),
  /^\d{1,3}\s*[.)–-]\s*[([][^)\]]{3,90}[-/–,\s](19|20)\d{2}[^)\]]*[)\]]/,
  /^(hora de (responder|praticar)|vamos (praticar|treinar|às questões)|como (esse|este|o) (tema|assunto) (foi cobrado|caiu)|lista de (quest|exerc)|bateria de quest|quest(ões|oes) (comentadas|de (prova|concurso|fixa)|propostas|para (treinar|praticar))|exerc[íi]cios (comentados|de fixa|propostos)|gabaritos?$)/i,
  /\b(já caiu|caiu|foi cobrad[ao]|cobrou)\b.{0,50}\b(prova|concurso|banca|exame)\b.{0,60}:$/i,
  /\b(enunciado|quest[ãa]o|pergunta)\b[^|;\t]{0,40}[|;\t].{0,160}\b(gabarito|resposta)\b/i, // cabeçalho de planilha de questões
  // Chamada para a questão no passado: «Veja como a Vunesp cobrou antes:», «extraído de questão da
  // CESPE:». No presente («a banca cobra muito») é dica de estudo e fica. «Extraído» só com questão,
  // prova ou banca: «O laudo extraído do exame de corpo de delito deve conter:» é teoria.
  new RegExp(`^(?=.*\\b(?:quest[ãa]o|prova|concurso|banca|exame|${BANCAS})\\b).{0,90}\\b(?:cobrou|cobrad[ao]|caiu|explorou)\\b.{0,60}:$`, "i"),
  new RegExp(`^(?=.*\\b(?:quest[ãa]o|prova|concurso|banca|${BANCAS})\\b).{0,90}\\bextra[íi]d[ao]\\b.{0,60}:$`, "i"),
  /\b(?:trouxe|apresentou|propôs|cobrou)\s+(?:o seguinte|a seguinte|este|esta)\s+(?:enunciado|quest[ãa]o|assertiva|item|afirma[çc][ãa]o)\s*:$/i, // «…a prova do MPU trouxe o seguinte enunciado:»
];
// Cabeçalho cargo + ano, sem banca: «Analista (TRE BA) 2017», «2023 - Escrevente Técnico Judiciário (TJ SP)».
// Só na FORMA de cabeçalho: cargo logo no começo, ano no começo, no fim ou entre parênteses, e a linha
// seguinte não continua a frase. «Com o Pacote Anticrime de 2019 o Juiz das garantias passou» é teoria.
const CARGO = "Ju[íi]za?|Analista|T[ée]cnic[oa]|Escrevente|Promotor|Defensor|Procurador|Delegad[oa]|Auditor|Perit[oa]|Oficial|Agente|Assistente|Escriv[ãa]|Assessor|Magistratura";
const CABECALHO_CARGO = new RegExp(`^(?=.{0,110}$)(?=[^.;:]*$)(?=[\\p{Lu}\\d])(?=.{0,40}(?<!\\p{L})(?:${CARGO})(?!\\p{L}))(?:(?:19|20)\\d{2}\\s*[-–/|]|.*(?:\\b(?:19|20)\\d{2}\\)?|\\([^)]*\\b(?:19|20)\\d{2}\\b[^)]*\\))\\s*$)`, "u");
const CORPO = [
  /^(gabarito\b|quem (errou|acertou|marcou|assinalou)\b.{0,60}\b(alternativa|letra|item|assertiva))/i, // «Quem errou assinalou a alternativa “e”…» é comentário de gabarito
  /^resposta(s)?(\s+(correta|oficial|comentada))?\s*(\(?[A-Ea-e]\)\s*)?[:–-]/i, // «Resposta (B):»
  /^(solu[çc][ãa]o|resolu[çc][ãa]o)\s*:?$/i,
  /^coment[áa]rios?(\s+d[oa]\s+(professora?|autora?|quest[ãa]o))?\s*:/i,
  /^(certo|errado|corret[ao]|incorret[ao]|errad[ao])[.!]?$/i,
  /^((a|o)\s+)?(item|itens|assertivas?|alternativas?|letras?|op[çc][ãa]o|afirma(tiva|[çc][ãa]o))\s+["“«(]?([A-E]|[IVX]+|\d{1,2})\b.{0,40}\b(in)?(corret|errad|cert|fals|verdadeir)/i,
  /^((a|o)\s+)?(item|assertiva|alternativa|afirmativa|quest[ãa]o)\s+(correta|errada|incorreta|est[áa]\s+(corret|incorret|cert|errad)|é a (letra|de letra))/i,
  /\bjulgue\s+(o|os|a|as)\s+(pr[óo]xim|seguint|ite|asserti|afirma)/i,
  /\b(assinale|marque|indique)\s+(a|o)\s+(alternativa|op[çc][ãa]o|assertiva|afirma|item|[úu]nica|corret|incorret)/i,
  /\b(correto|incorreto)\s+(o que se afirma|afirmar)\b.*:$/i,
  /^quais\s+est[ãa]o\s+corretas/i,
  /\(\s*\)\s*(certo|errado|verdadeir|fals|[CEVF]\b)/i,
];
// Linguagem de quem CORRIGE uma questão («a assertiva está errada porque…»), no comentário sem rótulo.
// Lida na linha e na seguinte juntas (o PDF quebra a frase). Fora de propósito: «a questão foi tratada
// no Tema…», «o Enunciado 412 exige…» e «obrigação alternativa», que são teoria.
const ERRO = "(?:in)?corret[ao]s?|errad[ao]s?|equivocad[ao]s?|fals[ao]s?|verdadeir[ao]s?";
const COMENTARIO = [
  new RegExp(`\\b(?:as?|os?|ess[ae]s?|est[ae]s?|n?as demais|as outras)\\s+(?:assertivas?|alternativas?|afirmativas?|letras?|itens|item|op[çc](?:ão|ões))\\b[^.;]{0,80}?\\b(?:est(?:á|ão)|é|são|ficam?|torna(?:m|-se)?)\\s+(?:${ERRO})\\b`, "i"),
  new RegExp(`^(?:${ERRO}|certo|errado)\\s*[.,:–-]\\s*(?:porque|pois|uma vez que|já que|de acordo com|conforme|nos termos|segundo|a |o |os |as )`, "i"),
  /\b(?:a|essa) quest[ãa]o (?:exig(?:e|ia|iu)|cobr(?:a|ou|ava)|pede|pedia|pediu|quer|queria)\b/i,
  // No presente («a banca cobra muito», «o examinador tenta confundir») é dica de estudo: fica.
  /\b(?:a banca|o examinador)\b[^.;]{0,50}?\b(?:exigiu|cobrou|pediu|queria|quis|trocou|inverteu|tentou|considerou|afirmou|misturou|alterou|substituiu)\b/i,
  /\b(?:o enunciado da quest[ãa]o|gabarito da (?:banca|quest[ãa]o)|nosso gabarito|resposta da quest[ãa]o)\b/i,
  /\b(?:o erro|a incorre[çc][ãa]o) d[ao] (?:assertiva|alternativa|afirmativa|item|letra|quest[ãa]o)\b/i,
];

// Marcas no meio da linha (PDF ou página que perdeu as quebras): cada uma passa a abrir linha.
function abrirLinhas(texto) {
  return String(texto || "").replace(/\r/g, "").split("\n").flatMap((l) => {
    let t = l.replace(/(\S)[ \t]+(?=(?:Quest[ãa]o\s+\d|QUEST[ÃA]O\s+\d|Q\d{5,}\b|Gabarito(?:\s+\p{L}+)?\s*:|GABARITO\b|Coment[áa]rios?(?: d[oa] \p{L}+)?\s*:|\d{1,2}(?:\.\d{1,2})+\.?\s+\p{Lu}\p{L}+))/gu, "$1\n");
    if (/(^|\s)\(?A\)\s/.test(t) && /\s\(?B\)\s/.test(t)) t = t.replace(/(\S)[ \t]+(?=\(?[A-E]\)\s)/g, "$1\n");
    return t.split("\n");
  });
}

// Título confiável: numeração de dois ou mais níveis («11.6.3 Solidariedade»). Sem ponto final, curto.
const TITULO = /^(\d{1,2}(?:\.\d{1,2})+)\.?\s+(\p{Lu}[^\n]{2,100})$/u;
// MARCO de material de lei seca, que não numera títulos: «Art. 145» sozinho na linha, «CAPÍTULO II»,
// «TÍTULO IV», «SEÇÃO I». Encerra o corte como o título (sem ele, uma questão no começo levava a
// apostila inteira, até o fim) e limita o recuo da questão sem começo marcado.
const MARCO = /^(?:Art\.?\s*\d{1,4}(?:\s*[º°o]|-[A-Z])?\.?|(?:T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|LIVRO)\s+[IVXLC\d]+\b.{0,100})$/u;
// Depois do gabarito, o texto da lei que volta («§ 6º Reconhecido…», «Art. 203, § 4º Os atos…»).
// «(Art. 452)» sozinho na linha é a referência do artigo que começa.
const LEI = /^(?:(?:§\s*\d{1,3}\s*[º°o]?|Art\.?\s*\d{1,4}\s*[º°o]?[,.]?)\s+\S|\(Art\.?\s*\d{1,4}[^()]{0,30}\)$)/u;
const REF_ART = /^\(Art\.?\s*\d{1,4}[^()]{0,30}\)$/u;
// Inciso da lei («III - Declarar-se-á IMPEDIDO…»), também só depois do gabarito, sem linguagem de
// correção e só se CONTINUA a numeração da lei vista antes da questão (II antes, III agora). Comentário
// enumerado («I – Conforme o art. 144…») e assertivas («I – O juiz é impedido…») recomeçam do I.
const INCISO = /^([IVXL]{1,6})\s*[-–]\s+\p{Lu}/u;
const romano = (r) => { const v = { I: 1, V: 5, X: 10, L: 50 }; let t = 0; for (let k = 0; k < r.length; k++) { const a = v[r[k]], b = v[r[k + 1]] || 0; t += a < b ? -a : a; } return t; };
// Emoji e símbolos no começo da linha («📝VUNESP…», «☑ Gabarito "C"») não escondem a marca.
const SIMBOLOS = /^[\p{Extended_Pictographic}\u2022\u2023\u25A0-\u25FF\u2190-\u21FF\u2600-\u27BF\uFE0E\uFE0F\u200D\s]+/u; // e marcador «•»
const RECUO = 80; // linhas: enunciado de questão sem começo marcado não passa disso
const DE_QUESTOES = /quest(ões|oes)|exerc[íi]cio|simulado|gabarito/i;
const SEQ = /^([IVX]{1,5}|\d{1,2})\.\s+(\p{Lu}[^.;:!?,]{2,70})$/u;
const ROMANO = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
const ordem = (x) => (/^\d/.test(x) ? { tipo: "n", v: Number(x) } : { tipo: "r", v: ROMANO[x] || 0 });

// Para cada linha: fica (true) ou sai (false).
function escolher(linhas) {
  const L = linhas.map((l) => l.trim().replace(SIMBOLOS, ""));
  const vezes = new Map();
  for (const l of L) if (TITULO.test(l) || MARCO.test(l)) vezes.set(l, (vezes.get(l) || 0) + 1);
  // Repetido três vezes ou mais é cabeçalho de página, não título: não encerra o corte.
  const titulo = (l) => { const m = TITULO.exec(l); return m && vezes.get(l) < 3 && !/[.;:,]$/.test(l) ? m : null; };
  const marco = (l) => MARCO.test(l) && vezes.get(l) < 3;
  const letra = (l, c) => new RegExp(`^\\(?${c}(\\)|\\.\\s|\\s?[-–]\\s)`).test(l);
  // Alternativas: A) e B) em linhas próximas. «A.», «A –» e minúsculas só com o comando da questão logo
  // antes: a teoria também enumera assim, e as alíneas da lei são a), b), c).
  const alternativas = (i) => {
    const perto = (c) => L.slice(i + 1, i + 16).some((x) => letra(x, c));
    const maiuscula = letra(L[i], "A");
    if (maiuscula && /^\(?A\)/.test(L[i])) return perto("B");
    if (!(maiuscula ? perto("B") : /^\(?a\)/.test(L[i]) && perto("b"))) return false;
    // «EXCETO:» antes de a), b) é o jeito da lei listar exceções (CPC, art. 152, IV): só vale nas maiúsculas.
    const comando = maiuscula ? /(corret[ao]|incorret[ao]|exceto|afirmar que)\s*:?$|assinale|marque/i : /(corret[ao]|incorret[ao]|afirmar que)\s*:?$|assinale|marque/i;
    const ultimas = L.slice(Math.max(0, i - 4), i).filter(Boolean).slice(-2);
    const pergunta = ultimas[ultimas.length - 1] || "";
    // Pergunta curta ou em caixa-alta («DE QUEM?» antes de a) JUIZ, b) CÔNJUGE) é esquema de
    // memorização, não enunciado.
    return comando.test(ultimas.join(" ")) || (/\?\s*:?$/.test(pergunta) && pergunta.length >= 20 && /\p{Ll}/u.test(pergunta));
  };
  const numerada = (i) => /^\d{1,3}\s*[.)–-]\s+\S/.test(L[i]) && !TITULO.test(L[i]) && L.slice(i + 1, i + 25).some((_, k) => alternativas(i + 1 + k));

  const fica = L.map(() => true);
  let desde = 0;          // começo da teoria em curso: até onde recuar quando a questão não tem começo marcado
  let cortando = false, corteEm = 0, viuCorpo = false, secao = "";
  let seq = { r: 0, n: 0 }; // último título «II.» / «3.» visto na teoria
  let inciso = 0;           // último inciso da lei visto na teoria (antes da questão)
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (l === MARCA) { desde = i + 1; continue; }
    const t = titulo(l);
    if (t && !(secao && (t[1] + ".").startsWith(secao + "."))) {
      secao = DE_QUESTOES.test(t[2]) ? t[1] : "";
      cortando = !!secao; corteEm = i; viuCorpo = false; seq = { r: 0, n: 0 };
      if (cortando) fica[i] = false; else desde = i + 1;
      continue;
    }
    if (!secao && marco(l)) { cortando = false; desde = i + 1; inciso = 0; continue; }
    const s = SEQ.exec(l);
    if (cortando) {
      // Passado o gabarito, a lei que volta encerra o corte (a linha fica).
      const mi = INCISO.exec(l);
      const continua = mi && inciso > 0 && romano(mi[1]) === inciso + 1 && !/corret|errad|cert[ao]|fals|verdadeir|equivocad/i.test(l)
        && !L.slice(corteEm, i).some((x) => { const m = INCISO.exec(x); return m && romano(m[1]) < romano(mi[1]); }); // a questão enumerou («I –» das assertivas)
      if (viuCorpo && !secao && (LEI.test(l) || continua)) { cortando = false; desde = i + 1; inciso = continua ? inciso + 1 : REF_ART.test(l) ? 0 : inciso; continue; }
      // Retoma em «II. Perspectiva interna» só se a teoria antes do corte tinha o «I.», a questão já
      // passou do gabarito e o comentário não traz a própria enumeração.
      if (s && viuCorpo && !secao && !/corret|errad|cert[ao]|fals|verdadeir/i.test(l)) {
        const o = ordem(s[1]), prox = L.slice(i + 1).find(Boolean) || "";
        const enumera = L.slice(corteEm, i).some((x) => { const m = /^([IVX]{1,5}|\d{1,2})\s*[.)–-]/.exec(x); return m && ordem(m[1]).tipo === o.tipo && ordem(m[1]).v < o.v; });
        if (o.v > 1 && seq[o.tipo] === o.v - 1 && !enumera && /^[\p{Lu}[]/u.test(prox)) { cortando = false; desde = i + 1; seq[o.tipo] = o.v; continue; }
      }
      // Gabarito ou frase de quem corrige: a questão já passou do enunciado.
      if (CORPO.slice(0, 4).some((r) => r.test(l)) || COMENTARIO.some((r) => r.test(l && L[i + 1] ? `${l} ${L[i + 1]}` : l))) viuCorpo = true;
      fica[i] = false;
      continue;
    }
    if (INICIO.some((r) => r.test(l)) || numerada(i)) { cortando = true; corteEm = i; viuCorpo = false; fica[i] = false; continue; }
    if (CABECALHO_CARGO.test(l) && !/^\p{Ll}/u.test(L.slice(i + 1).find(Boolean) || "")) { cortando = true; corteEm = i; viuCorpo = false; fica[i] = false; continue; }
    const par = l && L[i + 1] && !titulo(L[i + 1]) ? `${l} ${L[i + 1]}` : l;
    if (CORPO.some((r) => r.test(l)) || COMENTARIO.some((r) => r.test(par)) || alternativas(i)) {
      // Sem começo marcado: não dá para saber onde o enunciado começou. Sai tudo desde o último título.
      // Sem título nenhum (livro corrido), o recuo iria até a primeira página: no máximo RECUO linhas.
      const de = Math.max(desde, i - RECUO);
      for (let k = de; k <= i; k++) fica[k] = false;
      cortando = true; corteEm = de; viuCorpo = CORPO.slice(0, 4).some((r) => r.test(l));
      continue;
    }
    if (s) { const o = ordem(s[1]); if (o.v) seq[o.tipo] = o.v; }
    const mi = INCISO.exec(l); if (mi) inciso = romano(mi[1]); else if (REF_ART.test(l)) inciso = 0;
  }
  return fica;
}

const montar = (linhas, fica) => {
  const out = [];
  linhas.forEach((l, i) => { if (fica[i]) out.push(l); else if (linhas[i].trim() && out[out.length - 1] !== MARCA) out.push(MARCA); });
  return out.join("\n");
};

// Texto corrido. Devolve { texto, retirou }; `texto` traz a MARCA onde houve corte.
export function separarQuestoes(texto) {
  const linhas = abrirLinhas(texto);
  const fica = escolher(linhas);
  const t = montar(linhas, fica);
  return { texto: t, retirou: t.includes(MARCA) };
}
// Páginas (ou itens) em sequência: a questão que começa numa página continua cortada na seguinte.
export function separarPaginas(paginas) {
  const todas = [], dono = [];
  (paginas || []).forEach((p, k) => abrirLinhas(p && p.texto).forEach((l) => { todas.push(l); dono.push(k); }));
  const fica = escolher(todas);
  const porPagina = (paginas || []).map(() => ({ l: [], f: [] }));
  todas.forEach((l, i) => { porPagina[dono[i]].l.push(l); porPagina[dono[i]].f.push(fica[i]); });
  return (paginas || []).map((p, k) => ({ ...p, texto: montar(porPagina[k].l, porPagina[k].f) }));
}
export const semMarcas = (t) => String(t || "").split(MARCA).join("\n").replace(/\n{3,}/g, "\n\n").trim();
// Sobrou teoria para gerar? (cabeçalhos e links soltos não contam)
export const temTeoria = (t) => (semMarcas(t).replace(/https?:\S+/g, " ").match(/\p{L}{3,}/gu) || []).length >= 25;

// QUESTÕES DE PROVA JÁ GUARDADAS no app que apareçam no material: saem mesmo sem marca nenhuma. Aqui o
// texto é conhecido: saem só as linhas dele, não a seção. Exige a maior parte do enunciado, para não
// tirar o artigo de lei que a questão transcreveu.
const PASSO = 40;
export function tirarConhecidas(paginas, questoes) {
  const pags = paginas || [], linhas = [], dono = [];
  pags.forEach((p, k) => String((p && p.texto) || "").split("\n").forEach((l) => { linhas.push(l); dono.push(k); }));
  const de = []; let T = ""; // de[n] = onde começa a linha n no texto compacto
  for (const l of linhas) { de.push(T.length); T += l === MARCA ? "" : compacto(l); }
  if (T.length < PASSO || !(questoes || []).length) return pags;
  const pedacos = (t) => { const c = compacto(t), o = []; for (let i = 0; i + PASSO <= c.length; i += PASSO) o.push(c.slice(i, i + PASSO)); return o; };
  const onde = new Map(); // pedaço procurado → posição no texto
  const alvos = questoes.map((q) => ({ e: pedacos(q.enunciado), a: (q.alternativas || []).flatMap(pedacos) })).filter((x) => x.e.length >= 3);
  for (const x of alvos) for (const p of [...x.e, ...x.a]) onde.set(p, -1);
  for (let i = 0; i + PASSO <= T.length; i++) { const p = T.slice(i, i + PASSO); if (onde.get(p) === -1) onde.set(p, i); }
  const fora = new Set();
  for (const x of alvos) {
    const achou = x.e.filter((p) => onde.get(p) >= 0);
    if (achou.length < x.e.length * 0.6) continue;
    const ini = onde.get(achou[0]);
    for (const p of [...achou, ...x.a]) {
      const em = onde.get(p);
      if (em < 0 || Math.abs(em - ini) > 8000) continue; // alternativa igual em outro lugar é teoria
      for (let n = linhaEm(de, em); n < de.length && de[n] < em + PASSO; n++) if (linhas[n].trim()) fora.add(n);
    }
  }
  if (!fora.size) return pags;
  const por = pags.map(() => ({ l: [], f: [] }));
  linhas.forEach((l, i) => { por[dono[i]].l.push(l); por[dono[i]].f.push(!fora.has(i)); });
  return pags.map((p, k) => ({ ...p, texto: montar(por[k].l, por[k].f) }));
}
// Última linha que começa em `em` ou antes.
function linhaEm(de, em) {
  let a = 0, b = de.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (de[m] <= em) a = m; else b = m - 1; }
  return a;
}

// Trecho escolhido na busca ou selecionado no leitor: pode ser o miolo de um comentário, sem marca
// nenhuma. Compara com o material: se algum pedaço só existe na parte retirada, o trecho não serve.
const compacto = (t) => String(t || "").normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
export function trechoEmQuestao(trecho, completo, teoria) {
  const t = compacto(trecho), A = compacto(completo), B = compacto(semMarcas(teoria));
  const passo = 40;
  if (t.length < passo) return t.length > 0 && A.includes(t) && !B.includes(t);
  for (let i = 0; i + passo <= t.length; i += passo) { const p = t.slice(i, i + passo); if (A.includes(p) && !B.includes(p)) return true; }
  return false;
}
// Página do Caderno: as quebras dos blocos viram linhas (sem elas, as marcas não abrem linha).
// Etapa 3 (D-3d): texto de resumo para os PROMPTS de IA. As fórmulas desenhadas (nós .rt-math /
// .rt-math-block com data-tex) viram LaTeX entre \( … \) e \[ … \] em vez do fallback linear
// («b 2»). O extrator de sempre (linhasDeHTML, stripHTML, regex) roda sobre o HTML com a fórmula
// trocada por um marcador; o marcador volta como LaTeX no fim, intacto (sem passar pela limpeza
// de tags e entidades, que comeria «<», «&» das matrizes etc.). Sem nó de fórmula, a saída é a de
// hoje, byte a byte. Os auxiliares globais NÃO mudam: só quem monta prompt chama isto.
const RE_ABRE_MAT = /<(span|div)\b([^>]*?\bclass\s*=\s*"[^"]*\brt-math(?:-block)?\b[^"]*"[^>]*)>/gi;
const desescA = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
function trocarFormulas(html, troca) {
  const h = String(html || "");
  if (!/rt-math/.test(h)) return h;
  let out = "", i = 0, m;
  RE_ABRE_MAT.lastIndex = 0;
  while ((m = RE_ABRE_MAT.exec(h))) {
    const tag = m[1].toLowerCase(), attrs = m[2];
    const cls = ((/\bclass\s*=\s*"([^"]*)"/i.exec(attrs) || [])[1] || "").split(/\s+/);
    const bloco = tag === "div" && cls.includes("rt-math-block");
    if (!(bloco || (tag === "span" && cls.includes("rt-math")))) continue;
    const dt = /\bdata-tex\s*=\s*"([^"]*)"/i.exec(attrs);
    if (!dt) continue;
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
    re.lastIndex = RE_ABRE_MAT.lastIndex;
    let prof = 1, t, fim = -1;
    while ((t = re.exec(h))) { if (t[1]) { if (!--prof) { fim = re.lastIndex; break; } } else prof++; }
    if (fim < 0) break;
    out += h.slice(i, m.index) + troca(desescA(dt[1]).trim(), bloco);
    i = fim;
    RE_ABRE_MAT.lastIndex = fim;
  }
  return out + h.slice(i);
}
export function comFormulasTex(html, extrair) {
  const tokens = [];
  // Etapa 5 (§13.4): complemento da IA vai para a IA entre marcadores (não é material).
  html = marcarComplementos(html);
  const h = trocarFormulas(html, (tex, bloco) => {
    tokens.push(bloco ? `\\[${tex}\\]` : `\\(${tex}\\)`);
    const k = `\uE000${tokens.length - 1}\uE001`;
    return bloco ? `<p>${k}</p>` : ` ${k} `;
  });
  if (!tokens.length) return extrair(String(html || ""));
  return String(extrair(h)).replace(/\uE000(\d+)\uE001/g, (_, k) => tokens[+k]);
}
// HTML com as fórmulas já em LaTeX (para quem só precisa da troca; não serve para exibir).
export const formulasComoTex = (html) => comFormulasTex(html, (x) => x);
export const resumoParaIA = (html) => comFormulasTex(html, linhasDeHTML);
export const linhasDeHTML = (h) => String(h || "").replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/blockquote)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&[a-z]+;/gi, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();

// Teoria de um material guardado, limpo INTEIRO antes de virar bloco, página ou parte (a fatia pode
// começar no meio de um comentário). Guardada enquanto o conteúdo não muda.
const cache = new WeakMap();
export function teoriaDoDoc(doc) {
  const pags = Array.isArray(doc.paginas) ? doc.paginas : [];
  const chave = `${(doc.texto || "").length}|${pags.length}|${pags.reduce((s, p) => s + (p.texto || "").length, 0)}`;
  const g = cache.get(doc);
  if (g && g.chave === chave && g.texto0 === doc.texto) return g;
  const n = { chave, texto0: doc.texto, texto: separarQuestoes((doc.texto || "").trim()).texto, paginas: separarPaginas(pags) };
  cache.set(doc, n);
  return n;
}
export const erroSemTeoria = () => Object.assign(new Error("Nada foi enviado à IA. Fora das questões de prova, não sobrou teoria suficiente para gerar. Escolha outra fonte ou selecione no material um trecho que seja só teoria. Para treinar com as questões do próprio material, use Extrair."), { code: "SEM_TEXTO", semTeoria: true });
// Trecho escolhido na parte retirada: pode ser teoria, mas não dá para saber. Não vai.
export const erroTrecho = () => Object.assign(new Error("Nada foi enviado à IA. Este texto está numa parte do material em que não consegui separar a teoria das questões com segurança. Selecione outro trecho ou use outra fonte."), { code: "SEM_TEXTO", trechoRecusado: true });

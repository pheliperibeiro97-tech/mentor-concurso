// Legislação: parser do HTML oficial (Planalto) → artigos com a LETRA EXATA e detecção de
// REVOGADO (o Planalto marca revogado com <strike>/<s>/<del>, e às vezes zero texto "(Revogado)",
// então SÓ o HTML revela). Nada de OCR nem IA adivinhando a letra. Também busca a página no
// app desktop (Tauri, sem CORS); na web, CORS bloqueia → o usuário cola o texto.

// Número de artigo: «5», «1003» ou «1.003» (o milhar com ponto é UM número: o CPC, o CC e as Normas da
// CGJ passam de mil). Antes «Art. 1.003» era lido como «Art. 1», e o CPC importado parava no art. 999.
export const NUM_ART = String.raw`\d{1,3}(?:\.\d{3})+(?!\d)|\d+`;
const RE_NUM_REF = new RegExp(String.raw`\bart(?:igo)?s?\.?\s*(${NUM_ART})`, "i");
// Número (inteiro) do artigo de uma referência: «Art. 1.003, CPC» → 1003; null se não houver.
export function numeroDoArtigo(ref) {
  const m = String(ref || "").match(RE_NUM_REF);
  return m ? +m[1].replace(/\./g, "") : null;
}
// Prefixo «Art. 5º-A - » / «Artigo 5° - » (São Paulo) no começo do texto do artigo.
export const RE_PREFIXO_ART = new RegExp(String.raw`^\s*Art(?:igo)?\.?\s*(?:${NUM_ART})\s*\.?[ºo°]?(?:-[A-Z](?![A-Za-zÀ-ÿ]))?\s*[-–—.:]*\s*`, "i");

// Detecta o nome curto da norma a partir do cabeçalho/título do documento.
function detectarNormaTexto(t) {
  const h = String(t || "").slice(0, 3000);
  // Códigos conhecidos pelo NOME que aparece na ementa/título (ordem: mais específico primeiro).
  // A CF exige o título COMPLETO ("Constituição da República Federativa") — uma mera menção a
  // "Constituição Federal" (comum em outras leis, ex.: CDC) NÃO deve identificar como CF.
  const CODIGOS = [
    { nome: "CF", re: /constitui[çc][ãa]o\s+da\s+rep[úu]blica\s+federativa/i },
    { nome: "CDC", re: /c[óo]digo\s+de\s+defesa\s+do\s+consumidor|defesa\s+do\s+consumidor/i },
    { nome: "CTN", re: /c[óo]digo\s+tribut[áa]rio\s+nacional/i },
    { nome: "CLT", re: /consolida[çc][ãa]o\s+das\s+leis\s+do\s+trabalho/i },
    { nome: "CPP", re: /c[óo]digo\s+de\s+processo\s+penal/i },
    { nome: "CPC", re: /c[óo]digo\s+de\s+processo\s+civil/i },
    { nome: "CP", re: /c[óo]digo\s+penal\b/i },
    { nome: "CC", re: /c[óo]digo\s+civil\b/i },
  ];
  for (const c of CODIGOS) if (c.re.test(h)) return c.nome;
  const res = h.match(/resolu[çc][ãa]o\s+n[ºo°.]*\s*(\d+)\/(\d{4})/i);
  if (res && /tribunal\s+de\s+justi[çc]a\s+do\s+estado\s+de\s+s[ãa]o\s+paulo/i.test(h)) return `Res. TJSP ${res[1]}/${res[2]}`;
  const m = h.match(/lei\s+(?:complementar\s+)?n[ºo°.]*\s*([\d.]+)(?:[^\n]*?\bde\b[^\n]*?(\d{4}))?/i);
  if (m) return `Lei ${m[1]}${m[2] ? "/" + m[2] : ""}`;
  return null;
}

// Texto de marcador editorial do Planalto (links <a> a descartar). NÃO casa referência cruzada
// da lei ("arts. 142 e 144 da CF") — só as anotações (Vigência, Redação dada, Incluído…).
const MARCA_EDIT = /^\(?\s*(Reda[çc][aã]o|Vide|Inclu[íi]d|Renumerad|Revogad|Vig[êe]ncia|Regulament|Produ[çc][aã]o de efeito|Mensagem|Veto|pela\s+(Lei|Emenda|Medida))/i;

// Remove as anotações de HISTÓRICO do dispositivo (não são a letra da lei) e normaliza espaços.
function limparCorpo(s) {
  return String(s || "")
    .replace(/\([^)]*\b(?:Reda[çc][aã]o dada|Vide|Inclu[íi]d[oa]|Renumerad[oa]|Revogad[oa]|Vig[êe]ncia|Regulamento|Produ[çc][aã]o de efeito|pela\s+Lei|pela\s+Emenda|pela\s+Medida)[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Remove RUBRICAS marginais do Planalto (títulos de crime/seção mesclados no texto, ex.: "Homicídio
// qualificado", "Feminicídio", "Homicídio contra menor de 14 (quatorze) anos", "Disposições comuns").
// Conservador: opera por linha (bloco) e só descarta uma linha (que não a 1ª/caput) se for CURTA,
// SEM pontuação de frase e SEM marcador de dispositivo (§, inciso, alínea, Pena, Art…). Parênteses de
// GRAFIA de número ("(quatorze)") são ignorados na medição — não são pontuação de frase. Um
// dispositivo real sempre termina em pontuação (;:.) ou começa por marcador → nunca é descartado.
function limparRubricas(vivo) {
  const marcador = /^(§|Parágrafo|Pena|Art|Vig|Vide|[IVXLCDM]{1,4}\s*[-–]|[a-z]\)|\d)/i;
  const linhas = String(vivo || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (let idx = 0; idx < linhas.length; idx++) {
    const t = linhas[idx];
    // (1) Critério ORIGINAL, conservador: curta, ≤5 palavras, SEM pontuação nem parênteses.
    const rubOrig = t.length <= 45 && t.split(/\s+/).length <= 5 && /[a-zà-ÿ]{3,}/.test(t) && !/[.,;:()]/.test(t) && !marcador.test(t);
    // (2) Ampliação SEGURA (rubrica com "(quatorze)" e até 8 palavras) — SÓ se a linha preceder um
    // marcador ESTRITO de dispositivo (a próxima linha começa por §/inciso-romano/alínea/Pena — NÃO
    // "Art", que casaria referência cruzada "arts. 142 e 144"). Assim a rubrica "Homicídio contra
    // menor de 14 anos" (antes de "IX -") sai, mas o conteúdo "contra autoridade… descrito nos"
    // (antes de "arts. 142…", do Art. 129) fica.
    const marcadorEstrito = /^(§|Parágrafo|Pena|Multa|[IVXLCDM]{1,4}\s*[-–]|[a-z]\))/;
    const semParen = t.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim(); // ignora "(quatorze)"
    const rubAmpliada = semParen.length <= 55 && semParen.split(/\s+/).length <= 8
      && /[a-zà-ÿ]{3,}/.test(semParen) && !/[.,;:]/.test(semParen) && !marcador.test(t)
      && marcadorEstrito.test(linhas[idx + 1] || "");
    if (!(out.length > 0 && (rubOrig || rubAmpliada))) out.push(t);
  }
  return out.join("\n");
}

// Repõe "(Revogado)" em marcadores de dispositivo (inciso/§) que ficaram ÓRFÃOS após a anotação
// "(Revogado pela Lei X)" do Planalto ser descartada — ex.: "VI - VII", "§ 2º-A § 2º-B", "§ 7º" no
// fim. Assim a numeração é preservada e um marcador não cola no seguinte (como o Planalto exibe).
// Só age quando o marcador é seguido DIRETAMENTE por outro marcador ou pelo fim (sem conteúdo).
function corrigirOrfaos(corpo) {
  return String(corpo || "")
    // Alínea: quando o Planalto só RISCA o texto (sem escrever "(Revogada)"), sobrava "a) b)" vazio
    // (CF, art. 7º, XXIX) — a pessoa não sabia se foi revogada ou se o sistema perdeu o texto.
    .replace(/(?<=^|[\s;:.])([a-z])\)\s*(?=(?:[a-z]\)|[IVXLCDM]{1,4}\s*[–-]|§|Parágrafo|$))/g, "$1) (Revogada) ")
    .replace(/\b([IVXLCDM]{1,4})\s*[–-]\s*(?=(?:[IVXLCDM]{1,4}\s*[–-])|§|$)/g, "$1 - (Revogado) ")
    .replace(/§\s*(\d+)\s*[ºoO°]?\s*(-\s*[A-Za-z])?\s*(?=§|$)/g, (m, n, suf) => `§ ${n}º${suf ? "-" + suf.replace(/[-\s]/g, "").toUpperCase() : ""} (Revogado) `)
    .replace(/\s+/g, " ").trim();
}

// Marca de linha (caractere de controle, nunca existe no texto da lei) para título sem palavra-chave.
export const TITULO_SOLTO = "\u0001";

// Detecta os cabeçalhos de ESTRUTURA (Livro/Parte/Título/Capítulo/Seção/Subseção) no início da
// linha e devolve: heads [{idx, nivel, rotulo, titulo}] em ordem, e snaps [{idx, path}] com a
// trilha hierárquica vigente a cada cabeçalho (os níveis mais profundos zeram a cada novo bloco).
function detectarEstrutura(texto, struck = null) {
  const NIV = { PARTE: 0, LIVRO: 1, TITULO: 2, CAPITULO: 3, SECAO: 4, SUBSECAO: 5 };
  const NOME = { LIVRO: "Livro", PARTE: "Parte", TITULO: "Título", CAPITULO: "Capítulo", SECAO: "Seção", SUBSECAO: "Subseção" };
  const semAcento = (s) => s.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  // CAIXA ALTA ("DOS CRIMES…") vira sentence-case ("Dos crimes…"); se já tem minúscula, mantém.
  const bonito = (s) => (!s || /[a-zà-ÿ]/.test(s) ? s : s.toLowerCase().replace(/^\s*([a-zà-ÿ])/, (m, c) => c.toUpperCase()));
  // Romano/dígito (com sufixo hifenado "II-A") fica maiúsculo; palavra (ÚNICO/GERAL) vira bonito.
  const numeroBonito = (n) => (/^([ivxlcdm]+|\d+)(-[a-z])?$/i.test(n) ? n.toUpperCase() : bonito(n));
  // Token do "número" no início de um texto: romano/dígito (+ sufixo -A) ou ÚNICO/GERAL/ESPECIAL…
  const reNum = /^(?:([IVXLCDM]+|\d+)(?:-[A-Z])?|[ÚU]NIC[OA]|GERAL|ESPECIAL|PRELIMINAR|TRANSIT[ÓO]RI[AO]S?)\b/i;
  // Sem âncora "$" no fim: "." não cruza "\r"; o Planalto às vezes gruda "\r" no keyword
  // ("CAPÍTULO\r"), e "(.*)$" falharia. "(.*)" captura o resto da linha (para antes do "\r").
  // Keyword em CAIXA ALTA (Planalto sempre usa maiúsculas nos cabeçalhos). Sem o flag /i porque
  // "parte,"/"seção" minúsculos no meio de uma frase (que quebra no início de uma linha) geravam
  // cabeçalhos falsos — ex.: "parte, fato...;\nII - o" virava "Parte II o" e cortava a Parte Especial.
  const reKw = /^[ \t]*(LIVRO|PARTE|T[ÍI]TULO|CAP[ÍI]TULO|SUBSE[ÇC][ÃA]O|SE[ÇC][ÃA]O)\b[ \t]*(.*)/;
  // Exceção: a linha que é SÓ «Seção I» / «Capítulo II» (a Constituição escreve assim), nunca no meio de frase.
  const reKwMista = /^[ \t]*(T[íi]tulo|Cap[íi]tulo|Subse[çc][ãa]o|Se[çc][ãa]o)[ \t]+([IVXLC]+(?:-[A-Z])?)[ \t\r]*$/;
  const ehParada = (l) => l.startsWith(TITULO_SOLTO) || /^(LIVRO|PARTE|T[ÍI]TULO|CAP[ÍI]TULO|SUBSE[ÇC]|SE[ÇC]|Art(?:igo)?\.?\s)/i.test(l);

  // Scan LINHA-A-LINHA (o Planalto quebra "CAPÍTULO\nII-A" e nomes em várias linhas ALL CAPS,
  // intercalando linhas só com "\r"). Guardo o offset de cada linha para posicionar heads/corte.
  const linhas = texto.split("\n");
  const off = new Array(linhas.length);
  for (let i = 0, acc = 0; i < linhas.length; i++) { off[i] = acc; acc += linhas[i].length + 1; }
  const heads = [];
  for (let i = 0; i < linhas.length; i++) {
    // Título solto, sem «Capítulo»/«Seção» (Resolução 963, Normas da CGJ): a fonte o marca com TITULO_SOLTO.
    if (linhas[i].startsWith(TITULO_SOLTO)) { heads.push({ idx: off[i], nivel: 6, rotulo: bonito(linhas[i].slice(1).trim()), titulo: "" }); continue; }
    const mk = linhas[i].match(reKw) || linhas[i].match(reKwMista);
    if (!mk) continue;
    const kw = semAcento(mk[1]);
    const nivel = NIV[kw];
    if (nivel == null) continue;
    // Número: no resto desta linha ou na PRÓXIMA linha não vazia (quebra "CAPÍTULO"⏎"II-A").
    let numero = null, jNum = i, resto = (mk[2] || "").trim();
    let mn = resto.match(reNum);
    if (mn) numero = mn[0];
    else {
      for (let k = i + 1; k < linhas.length && k <= i + 3; k++) {
        const t = linhas[k].trim();
        if (!t) continue;
        mn = t.match(reNum);
        if (mn) { numero = mn[0]; jNum = k; resto = t; }
        break;
      }
    }
    if (!numero) { const o = resto.match(/^(PRIMEIRO|SEGUNDO|TERCEIRO|QUARTO|QUINTO|SEXTO)\b/); if (o) numero = o[0]; } // CTN: «LIVRO PRIMEIRO»
    if (!numero) continue;
    // Título: resto da linha do número após ele ("CAPÍTULO II - DOS CRIMES"), OU as linhas
    // seguintes em CAIXA ALTA (o nome pode quebrar em várias); pula linhas em branco e notas "(…)".
    let titulo = resto.slice(resto.indexOf(numero) + numero.length).replace(/^\s*[-–—:.]\s*/, "").trim();
    if (!titulo) {
      const partes = [];
      // Nome antigo tachado seguido do nome vigente (CF, Seção II do Cap. VII): vale só o vigente.
      const riscada = (k) => !!struck && [...linhas[k]].every((c, x) => /\s/.test(c) || struck[off[k] + x]);
      const viva = (de) => { for (let k = de; k < linhas.length && k <= jNum + 30; k++) { const t = linhas[k].trim(); if (!t || /^\(/.test(t)) continue; if (ehParada(t)) return false; if (!riscada(k)) return true; } return false; };
      for (let k = jNum + 1; k < linhas.length && k <= jNum + 30; k++) {
        const t = linhas[k].trim();
        if (!t) continue;
        if (/^\(/.test(t)) { if (partes.length) break; else continue; } // nota antes do nome: pula; depois: encerra
        if (ehParada(t)) break;
        if (!partes.length && riscada(k) && viva(k + 1)) continue;
        const temMinuscula = /[a-zà-ÿ]/.test(t);
        // Nome misto partido no meio («…Contra os Princípios da» / «Administração Pública»): segue enquanto a linha pedir complemento.
        const pede = partes.length > 0 && /[a-zà-ÿ]/.test(partes[partes.length - 1]) && /(?:\s|^)(?:d[aeo]s?|e|a|o|as|os|em|n[ao]s?|ao|aos|à|às|por|para|com|que|ou)$/.test(partes[partes.length - 1]);
        if (pede) { partes.push(t); continue; }
        if (partes.length && /[a-zà-ÿ]/.test(partes[partes.length - 1])) break;
        if (!partes.length) { partes.push(t); } // nome de 1 linha (misto) ou início ALL CAPS
        else { if (temMinuscula) break; partes.push(t); } // continua só enquanto CAIXA ALTA
      }
      titulo = partes.join(" ");
    }
    heads.push({ idx: off[i], nivel, rotulo: `${NOME[kw]} ${numeroBonito(numero)}`.trim(), titulo: bonito(titulo) });
  }
  const snaps = [];
  const cur = {};
  for (const h of heads) {
    for (const k of Object.keys(cur)) if (+k >= h.nivel) delete cur[k];
    cur[h.nivel] = { nivel: h.nivel || 1, rotulo: h.rotulo, titulo: h.titulo };
    snaps.push({ idx: h.idx, path: Object.keys(cur).map(Number).sort((a, b) => a - b).map((k) => cur[k]) });
  }
  return { heads, snaps };
}

// Reparo (v0.22.1) do que a v0.22.0 já tinha gravado: corta o script anti-robô do Planalto
// («(function(){var f5_cspm=…») colado no FIM de um artigo, com o « * » que o antecede. Só age
// quando o script INTEIRO está no FIM: começa em «(function(){var f5_cspm» e termina exatamente
// como o do Planalto termina («f5_cspm.go();}());»). Citar «f5_cspm» no meio do texto, ou um
// começo de script sem esse fim, não corta nada. Devolve o mesmo texto se não houver o que cortar.
const SCRIPT_F5_NO_FIM = /\s*\*?\s*\(\s*function\s*\(\s*\)\s*\{\s*var\s+f5_cspm\s*=[\s\S]*\bf5_cspm\.go\(\)\s*;?\s*\}\s*\(\s*\)\s*\)\s*;?\s*$/;
export function limparScriptColado(texto) {
  const t = String(texto == null ? "" : texto);
  const m = SCRIPT_F5_NO_FIM.exec(t);
  return m ? t.slice(0, m.index) : t;
}

// Parseia o HTML de uma lei (Planalto) → { norma, artigos:[{referencia, texto, revogado, estrutura}] }.
// Rastreia o tachado (strike) por caractere para marcar o revogado com precisão.
export function parsearLeiHTML(html, opts = {}) {
  if (typeof DOMParser === "undefined") return { norma: opts.norma || null, artigos: [] };
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const body = doc.body;
  if (!body) return { norma: opts.norma || null, artigos: [] };
  // Fora do texto da lei: scripts, estilos e afins. O Planalto injeta no fim da página um script
  // anti-robô (F5, «function(){var f5_cspm=…»} com um código ALEATÓRIO por acesso): ele grudava no
  // último artigo (CF: Art. 138 do ADCT, ~10 mil caracteres de JavaScript) e, como muda a cada
  // consulta, toda «Conferir atualização» acusava esse artigo como alterado.
  doc.querySelectorAll("script, style, noscript, template, iframe, object").forEach((el) => el.remove());
  // Norma: explícita > URL do catálogo (ex.: del2848compilado → "CP" → "Código Penal") > detecção no texto.
  const doCatalogo = opts.url ? CATALOGO_LEIS.find((c) => c.url === opts.url) : null;
  const norma = opts.norma || (doCatalogo && doCatalogo.nome) || detectarNormaTexto(body.textContent) || null;

  // Texto linear + máscara de "tachado" alinhada por caractere.
  let texto = "";
  const struck = [];
  const BLOCO = new Set(["P", "DIV", "BR", "TR", "LI", "TABLE", "H1", "H2", "H3", "H4", "UL", "OL", "BLOCKQUOTE"]);
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = walker.nextNode())) {
    if (n.nodeType === 1) { if (BLOCO.has(n.tagName) && !texto.endsWith("\n")) { texto += "\n"; struck.push(false); } continue; }
    let raw = String(n.nodeValue || "").replace(/ /g, " ");
    if (!raw) continue;
    let el = n.parentElement, s = false, skip = false;
    while (el && el !== body) {
      const tag = el.tagName ? el.tagName.toLowerCase() : "";
      // Links (<a>): remove SÓ se for marcador editorial (Vigência/"(Redação dada…)" etc.). Um <a>
      // pode ser referência cruzada da PRÓPRIA lei (ex.: "arts. 142 e 144 da CF") — essa fica.
      if (tag === "a") { if (MARCA_EDIT.test((el.textContent || "").trim())) skip = true; break; }
      if (tag === "strike" || tag === "s" || tag === "del") { s = true; break; }
      const stl = el.getAttribute ? el.getAttribute("style") || "" : "";
      if (/line-through/i.test(stl)) { s = true; break; }
      el = el.parentElement;
    }
    if (skip) continue;
    for (let i = 0; i < raw.length; i++) { texto += raw[i]; struck.push(s); }
  }

  if (opts.estadual) return parsearLeiTexto(...semNotasEstaduais(texto, struck), norma);
  return parsearLeiTexto(texto, struck, norma);
}

// ASSEMBLEIA LEGISLATIVA DE SP: cada mudança vem numa linha própria («- Inciso IV com redação dada pela
// Lei Complementar…», «- Vide…»), que não é letra da lei. Sai a linha inteira, e também o «(NR)». O título
// antigo de capítulo, riscado, sai para não virar o nome do capítulo.
function semNotasEstaduais(texto, struck) {
  const nota = /^\s*-\s*["“”']?(?:Vide|Caput|Artigos?|Par[aá]gr?[aá]?|§|Incisos?|Al[íi]neas?|Ite(?:m|ns)|Anexos?|Denomina|Suspens|Express|T[íi]tulo|Cap[íi]tulo|Se[çc]|Subse[çc]|Com\s|Reda[çc]|Revogad|Acrescentad|Regulament|Ver\s)/i;
  let out = ""; const st = [];
  let p = 0;
  for (const l of texto.split("\n")) {
    const riscada = l.trim() && [...l].every((c, k) => /\s/.test(c) || struck[p + k]);
    if (!nota.test(l) && !(riscada && !/^\s*Art/i.test(l))) {
      const nr = [...l.matchAll(/\s*\(NR\)/g)];
      for (let k = 0; k < l.length; k++) {
        if (nr.some((m) => k >= m.index && k < m.index + m[0].length)) continue;
        out += l[k]; st.push(!!struck[p + k]);
      }
      out += "\n"; st.push(false);
    }
    p += l.length + 1;
  }
  return [out, st];
}

// A SEQUÊNCIA dos artigos da própria lei: a maior subsequência em ordem não decrescente. Um artigo de
// OUTRA lei transcrito no fim («Art. 1.783-A» do Código Civil, no Estatuto da Pessoa com Deficiência) fica de
// fora: antes ele disputava o lugar do artigo de mesmo número. Se a sequência não cobrir quase tudo (texto
// colado fora de ordem), nada é descartado.
function sequenciaDosArtigos(marks) {
  const chave = (m) => +m.num * 100 + (m.letra ? m.letra.charCodeAt(0) - 64 : 0);
  const fim = [], ant = new Array(marks.length).fill(-1);
  marks.forEach((m, i) => {
    const k = chave(m);
    let lo = 0, hi = fim.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (chave(marks[fim[mid]]) <= k) lo = mid + 1; else hi = mid; }
    ant[i] = lo ? fim[lo - 1] : -1;
    fim[lo] = i;
  });
  const dentro = new Set();
  for (let i = fim.length ? fim[fim.length - 1] : -1; i >= 0; i = ant[i]) dentro.add(i);
  // Número que salta muito e é o último da sequência (nada depois dele a confirma) também é citação.
  const ord = [...dentro].sort((a, b) => a - b);
  while (ord.length > 5 && +marks[ord[ord.length - 1]].num > 2 * +marks[ord[ord.length - 2]].num) dentro.delete(ord.pop());
  return dentro.size >= marks.length * 0.6 ? marks.filter((_, i) => dentro.has(i)) : marks;
}

// Fecho da lei (local e data, assinaturas, anexos): vem depois do último artigo e não faz parte dele.
const FECHO = /^\s*(?:Bras[íi]lia|Rio de Janeiro|S[ãa]o Paulo|Pal[áa]cio d[oae]s?\s|Registre-se|REGISTRE-SE|Publicad[ao]\s+na|ANEXO\b|Este texto n[ãa]o substitui)/;
function semFecho(vivo) {
  const ls = vivo.split("\n");
  const k = ls.findIndex((l, i) => i > 0 && FECHO.test(l));
  return k > 0 ? ls.slice(0, k).join("\n") : vivo;
}
// A redação guardada só tem a mais o fecho que a leitura antiga deixava no último artigo?
export function soMudouOFecho(antigo, novo) {
  const a = String(antigo || "").trim(), n = String(novo || "").trim();
  return n.length > 20 && a.length > n.length && a.startsWith(n) && FECHO.test(a.slice(n.length));
}

// NOME JURÍDICO / tipo penal (rubrica marginal ANTES do "Art. N": "Homicídio simples", "Anterioridade
// da Lei"…). Varre a região entre o artigo anterior e este, de trás pra frente: pula notas/dispositivos,
// para num cabeçalho de estrutura, e devolve a 1ª linha curta sem pontuação (a rubrica). "" se não houver.
function extrairRubrica(texto, struck, from, to) {
  let reg = "";
  for (let k = from; k < to; k++) if (!struck[k]) reg += texto[k];
  const marcador = /^(§|Parágrafo|Pena|Multa|Art|Vig|Vide|Reda|\(|[IVXLCDM]{1,4}\s*[-–]|[a-z]\)|\d)/i;
  const kwEstru = /^(LIVRO|PARTE|T[ÍI]TULO|CAP[ÍI]TULO|SUBSE[ÇC]|SE[ÇC])\b/;
  const linhas = reg.split("\n").map((s) => s.trim()).filter(Boolean);
  for (let j = linhas.length - 1; j >= 0; j--) {
    const t = linhas[j];
    if (marcador.test(t)) continue;                 // nota "(Redação…)"/dispositivo → ignora
    if (kwEstru.test(t)) return "";                  // cabeçalho de estrutura → não há rubrica
    if (t.length > 60 || t.split(/\s+/).length > 9) return ""; // linha longa = corpo, não rubrica
    if (!/[a-zà-ÿ]{3,}/.test(t)) continue;           // número solto/romano → ignora
    if (/[.;:]/.test(t)) return "";                  // pontuação forte = frase do corpo → sem rubrica
    return t.replace(/\s+/g, " ");                    // rubrica encontrada
  }
  return "";
}

// Núcleo PURO (sem DOM): recebe o texto linear + a máscara de "tachado" por caractere e devolve
// os artigos com a estrutura. Separado do DOM para ser testável fora do browser.
export function parsearLeiTexto(texto, struck, norma = null) {
  // Marcadores de artigo NO INÍCIO da linha/bloco (evita "art. 170" citado no meio do texto).
  // Sufixo de letra (Art. 5º-A) só vale se for UMA letra isolada — não "Art. 124 - Provocar…"
  // (formato antigo com hífen antes da descrição). Lookahead: a letra não pode iniciar palavra.
  const re = new RegExp(String.raw`(?:^|\n)[ \t]*Art(?:igo)?\.?\s*(${NUM_ART})(?:\s*[ºo°])?(?:-([A-Z])(?![A-Za-zÀ-ÿ]))?`, "g");
  let marks = [];
  let m;
  while ((m = re.exec(texto))) marks.push({ idx: m.index, num: m[1].replace(/\./g, ""), letra: m[2] || "" });
  if (marks.length < 2) return { norma, artigos: [] };

  // ADCT (Constituição): a numeração REINICIA em "Art. 1º" depois do corpo principal. Sinal
  // robusto (não depende do cabeçalho/índice): o 1º "Art. 1º" que aparece DEPOIS do MAIOR artigo.
  let adctIdx = Infinity;
  let maxN = 0;
  for (const mk of marks) maxN = Math.max(maxN, +mk.num);
  if (maxN >= 30) {
    let posMax = -1;
    for (let i = marks.length - 1; i >= 0; i--) if (+marks[i].num === maxN) { posMax = marks[i].idx; break; }
    for (const mk of marks) if (mk.idx > posMax && mk.num === "1" && !mk.letra) { adctIdx = mk.idx; break; }
  }

  // Só a Constituição tem ADCT. Nas outras leis, a numeração que recomeça (1º, 2º…) é a das DISPOSIÇÕES
  // TRANSITÓRIAS (LC 1.111/2010); um «Art. 1º» sozinho depois do fim é outra lei transcrita.
  let transitorias = false;
  if (adctIdx < Infinity && !/^(CF|ADCT)/i.test(norma || "") && !/ato\s+das\s+disposi[çc][õo]es\s+constitucionais\s+transit/i.test(texto)) {
    const resto = marks.filter((k) => k.idx >= adctIdx);
    if (resto.length > 1 && resto[1].num === "2") transitorias = true;
    else { marks = marks.filter((k) => k.idx < adctIdx); adctIdx = Infinity; }
  }
  marks = [...sequenciaDosArtigos(marks.filter((k) => k.idx < adctIdx)), ...sequenciaDosArtigos(marks.filter((k) => k.idx >= adctIdx))];

  // Estrutura hierárquica: cada artigo herda a trilha (Livro/…/Seção) vigente na sua posição.
  const estrut = detectarEstrutura(texto, struck);
  const estruturaEm = (idx) => {
    if (idx >= adctIdx) return transitorias ? [{ nivel: 2, rotulo: "Disposições Transitórias", titulo: "" }] : []; // ADCT recomeça — a estrutura do corpo principal não vale ali
    let best = null;
    for (const s of estrut.snaps) { if (s.idx <= idx) best = s; else break; }
    return best ? best.path : [];
  };

  // Coleta candidatos e mantém, por referência, o de MAIOR texto vivo (a entrada do índice é
  // curta/vazia; o artigo real é o mais longo) — resolve o falso "(revogado)" de artigos válidos.
  const porRef = new Map();
  for (let i = 0; i < marks.length; i++) {
    const ini = marks[i].idx;
    let fim = i + 1 < marks.length ? marks[i + 1].idx : texto.length;
    // Corta o corpo no PRIMEIRO cabeçalho de estrutura depois do artigo (antes, o
    // "CAPÍTULO II / DOS CRIMES…" grudava no fim do texto deste artigo).
    for (const h of estrut.heads) if (h.idx > ini && h.idx < fim) { fim = h.idx; break; }
    if (fim - ini < 8) continue;
    // Texto do artigo = SÓ o NÃO-riscado (a versão vigente; descarta a redação antiga/revogada).
    let vivo = "";
    for (let k = ini; k < fim; k++) if (!struck[k]) vivo += texto[k];
    const ultimo = i + 1 === marks.length || (ini < adctIdx && marks[i + 1].idx >= adctIdx);
    if (ultimo) vivo = semFecho(vivo);
    const corpo = corrigirOrfaos(limparCorpo(limparRubricas(vivo)));
    const semRef = corpo.replace(RE_PREFIXO_ART, "").trim();
    const revogado = semRef.length < 6 || (/\(\s*revogad/i.test(texto.slice(ini, fim)) && semRef.length < 30)
      // «Art. 556. a Art. 560» e «Art. 561. e Art. 562.» (CPP): sobrou só o intervalo dos revogados.
      || /^(?:a|e)\s+(?:Art\.?\s*)?\d+\s*\.?$/i.test(semRef)
      // São Paulo escreve «Artigo 56 - Revogado.» e «Artigos 188 e 189 - Revogados.», sem parênteses.
      || /^(?:Artigos\s[\d\s,.eaº°-]+[-–—]\s*)?Revogad[oa]s?\.?$/i.test(semRef);
    const ord = /^[1-9]$/.test(marks[i].num) ? "º" : "";
    const trans = transitorias && marks[i].idx >= adctIdx;
    const norm2 = marks[i].idx >= adctIdx && !trans ? "ADCT" : norma;
    const numero = marks[i].num.replace(/\B(?=(\d{3})+$)/g, "."); // «1003» → «1.003», como na lei
    const ref = `Art. ${numero}${ord}${marks[i].letra ? "-" + marks[i].letra : ""}${trans ? " (Disp. Transitórias)" : ""}${norm2 ? ", " + norm2 : ""}`;
    const nomeJuridico = extrairRubrica(texto, struck, i > 0 ? marks[i - 1].idx : 0, ini);
    const cand = { referencia: ref, texto: corpo || "(revogado)", revogado, estrutura: estruturaEm(marks[i].idx), nomeJuridico, _len: semRef.length, _ord: i };
    const cur = porRef.get(ref);
    if (!cur || cand._len > cur._len) porRef.set(ref, cand);
  }
  const artigos = [...porRef.values()].sort((a, b) => a._ord - b._ord).map(({ _len, _ord, ...a }) => a);
  return { norma, artigos };
}

// Seleciona só PARTE dos artigos por intervalo/lista informada pelo usuário.
// Aceita "121-127", "121 a 127", "121-127, 155, 213-217", "art. 5, 121-124". Artigos com letra
// (5-A) entram pela base numérica. Vazio → devolve todos.
// `estrito` (recorte do edital): «337» é só o 337, sem o 337-A, e o ADCT nunca entra. Um artigo com letra
// («311-A») vale só para ele, sempre.
export function selecionarArtigos(artigos, spec, { estrito = false } = {}) {
  const s = String(spec || "").trim();
  if (!s) return artigos;
  const faixas = [], exatos = new Set();
  for (const tok of s.split(/[,;\n]+/)) {
    const t = tok.replace(/\bart(?:igos?)?\.?/gi, "").replace(/\s+(?:ao?|at[ée])\s+/gi, "-").replace(/\s+/g, "").replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1");
    const ml = t.match(/^(\d+)[ºo°]?-([A-Za-z])$/);
    if (ml) { exatos.add(`${ml[1]}-${ml[2].toUpperCase()}`); continue; }
    const mr = t.match(/^(\d+)[ºo°]?(?:-([A-Za-z]))?-(\d+)[ºo°]?(?:-([A-Za-z]))?$/);
    if (mr) { faixas.push([+mr[1], +mr[3], (mr[2] || "").toUpperCase(), (mr[4] || "").toUpperCase()]); continue; }
    const mn = t.match(/(\d+)/);
    if (mn && estrito) exatos.add(mn[1]);
    else if (mn) faixas.push([+mn[1], +mn[1]]);
  }
  if (!faixas.length && !exatos.size) return artigos;
  const letraDe = (ref) => (String(ref).match(/^Art\.\s*[\d.]+[ºo°]?-([A-Z])\b/) || [])[1];
  return artigos.filter((a) => {
    if (estrito && /ADCT$|Disp\. Transit/.test(a.referencia)) return false;
    const n = numeroDoArtigo(a.referencia);
    if (n == null) return false;
    const l = letraDe(a.referencia);
    return exatos.has(l ? `${n}-${l}` : String(n)) || faixas.some(([lo, hi, li, lf]) => n >= lo && n <= hi && !(li && n === lo && (l || "") < li) && !(lf && n === hi && (l || "") > lf)); });
}

// Catálogo de leis mais cobradas (nome curto + URL oficial). Fica atrás do botão "Importar lei".
export const CATALOGO_LEIS = [
  { nome: "CF", titulo: "Constituição Federal", url: "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm" },
  { nome: "CP", titulo: "Código Penal", url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm" },
  { nome: "CPP", titulo: "Código de Processo Penal", url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del3689compilado.htm" },
  { nome: "CC", titulo: "Código Civil", url: "https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm" },
  { nome: "CPC", titulo: "Código de Processo Civil", url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm" },
  { nome: "CDC", titulo: "Código de Defesa do Consumidor", url: "https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm" },
  { nome: "CTN", titulo: "Código Tributário Nacional", url: "https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm" },
  { nome: "CLT", titulo: "Consolidação das Leis do Trabalho", url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm" },
  { nome: "Lei 8.112/1990", titulo: "Regime Jurídico dos Servidores da União", url: "https://www.planalto.gov.br/ccivil_03/leis/l8112cons.htm" },
  { nome: "Lei 14.133/2021", titulo: "Nova Lei de Licitações", url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm" },
  { nome: "Lei 8.666/1993", titulo: "Licitações (antiga)", url: "https://www.planalto.gov.br/ccivil_03/leis/l8666cons.htm" },
  { nome: "Lei 9.099/1995", titulo: "Juizados Especiais Cíveis e Criminais", url: "https://www.planalto.gov.br/ccivil_03/leis/l9099.htm" },
  { nome: "Lei 12.153/2009", titulo: "Juizados Especiais da Fazenda Pública", url: "https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l12153.htm" },
  { nome: "Lei 8.429/1992", titulo: "Lei de Improbidade Administrativa", url: "https://www.planalto.gov.br/ccivil_03/leis/l8429.htm" },
  { nome: "Lei 13.146/2015", titulo: "Estatuto da Pessoa com Deficiência", url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm" },
  { nome: "Lei 10.261/1968", titulo: "Estatuto dos Funcionários Públicos Civis de São Paulo", url: "https://www.al.sp.gov.br/repositorio/legislacao/lei/1968/compilacao-lei-10261-28.10.1968.html" },
  { nome: "LC 1.111/2010", titulo: "Plano de Cargos e Carreiras do TJSP", url: "https://www.al.sp.gov.br/repositorio/legislacao/lei.complementar/2010/compilacao-lei.complementar-1111-25.05.2010.html" },
  { nome: "Res. TJSP 850/2021", titulo: "Teletrabalho no TJSP", url: "https://esaj.tjsp.jus.br/gcn-frontend-vue/legislacao/find/196070" },
  { nome: "Res. TJSP 963/2025", titulo: "Sistema eproc no TJSP", url: "https://esaj.tjsp.jus.br/gcn-frontend-vue/legislacao/find/229313" },
  { nome: "Regimento Interno TJSP", titulo: "Regimento Interno do TJSP", url: "https://www.tjsp.jus.br/Download/Portal/Biblioteca/Biblioteca/Legislacao/RegimentoInternoTJSP.pdf" },
  { nome: "NSCGJ", titulo: "Normas da Corregedoria Geral da Justiça (Tomo I)", url: "https://www.tjsp.jus.br/Corregedoria/Comunicados/NormasJudiciais" },
];

// LISTAS PRONTAS: para quem ainda não cadastrou o edital. O normal é a lista sair do edital do aluno
// (leis-edital.js); aqui, um recorte por concurso, cada lei separada. `artigos`: o intervalo cobrado (vazio = a lei inteira); `partes`: o recorte por
// divisão (nível da estrutura: 2 título, 3 capítulo, 4 seção, 5 subseção), para norma citada assim; `disc`: acha a disciplina do aluno pelo nome.
export const EDITAIS_LEIS = [
  {
    id: "tjsp", nome: "Escrevente do TJSP",
    leis: [
      { nome: "CP", grupo: "Direito Penal", disc: /^(?!.*process).*penal/, artigos: "293-305, 307, 308, 311-A, 312-317, 319-333, 336, 337, 339-347, 357, 359" },
      { nome: "CPP", grupo: "Direito Processual Penal", disc: /process.*penal/, artigos: "251-258, 261-267, 274, 351-372, 394-497, 531-538, 541-548, 574-667" },
      { nome: "CPC", grupo: "Direito Processual Civil", disc: /process.*civil/, artigos: "144-155, 188-275, 294-311, 318-538, 994-1026" },
      { nome: "Lei 9.099/1995", grupo: "Direito Processual Civil e Penal", disc: /process.*civil/, artigos: "3-19, 60-83, 88, 89" },
      { nome: "Lei 12.153/2009", grupo: "Direito Processual Civil", disc: /process.*civil/ },
      { nome: "CF", grupo: "Direito Constitucional", disc: /constitucional/, artigos: "5-13, 37-41, 92" },
      { nome: "Lei 10.261/1968", grupo: "Direito Administrativo", disc: /administrativ/, artigos: "1-86, 171-175, 239-323" },
      { nome: "Lei 8.429/1992", grupo: "Direito Administrativo", disc: /administrativ/ },
      { nome: "Res. TJSP 850/2021", grupo: "Legislação Interna", disc: /interna|corregedoria|regimento/ },
      { nome: "Res. TJSP 963/2025", grupo: "Legislação Interna", disc: /interna|corregedoria|regimento/ },
      { nome: "LC 1.111/2010", grupo: "Legislação Interna", disc: /interna|corregedoria|regimento/ },
      { nome: "Regimento Interno TJSP", grupo: "Legislação Interna", disc: /interna|corregedoria|regimento/ },
      { nome: "NSCGJ", grupo: "Legislação Interna", disc: /interna|corregedoria|regimento/, resumo: "Cap. II, Seção I; Cap. III, Seções I, II, V a XIX (na VIII, só as subseções I a III); Cap. XI, Seções I a VII",
        partes: [
          { 3: ["II"], 4: ["I"], 5: ["I", "II"] },
          { 3: ["III"], 4: ["I", "II", "V", "VI", "VII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX"] },
          { 3: ["III"], 4: ["VIII"], 5: ["I", "II", "III"] },
          { 3: ["XI"], 4: ["I", "II", "III", "IV", "V", "VI", "VII"] },
        ] },
      { nome: "Lei 13.146/2015", grupo: "Atualidades", disc: /atualidades|defici[eê]ncia|inclus/, artigos: "1-13, 34-38" },
    ],
  },
];

// Só o que o edital cobra desta lei. Sem recorte, a lei inteira.
// «Livro Segundo» (CTN) e «Livro II» são o mesmo; a comparação é por uma forma só.
const ORDINAIS = { primeiro: "I", segundo: "II", terceiro: "III", quarto: "IV", quinto: "V", sexto: "VI" };
const umaForma = (r) => String(r).replace(/^Livro (\S+)$/i, (m, o) => "Livro " + (ORDINAIS[o.toLowerCase()] || o));
// Divisões que o edital pede e que o texto da lei não tem com esse nome (para avisar, nunca calar).
export const partesSemArtigo = (artigos, lei) => ((lei && lei.partes) || []).filter((p) => !recortarEdital(artigos, { partes: [p] }).length);
export function recortarEdital(artigos, lei) {
  if (!lei || (!lei.partes && !lei.artigos)) return artigos.slice();
  const dentro = new Set(lei.artigos ? selecionarArtigos(artigos, lei.artigos, { estrito: true }) : []);
  if (lei.partes) for (const a of artigos) {
    const rot = (n) => { const x = (a.estrutura || []).find((e) => (n > 1 ? e.nivel === n : e.nivel === 1 && /^Parte/.test(e.rotulo) === (n === 0))); return x ? (n <= 1 ? umaForma(x.rotulo) : x.rotulo.replace(/^\S+\s+/, "")) : null; };
    if (lei.partes.some((p) => Object.keys(p).every((n) => { const r = rot(+n); return r == null ? +n === 5 : p[n].includes(r); }))) dentro.add(a); // sem subseção: é o começo da seção, entra
  }
  return artigos.filter((a) => dentro.has(a));
}

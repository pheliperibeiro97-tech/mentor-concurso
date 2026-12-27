// AS LEIS QUE O EDITAL DO ALUNO COBRA (F76). Lê o edital já cadastrado no concurso ativo (disciplinas e tópicos) e
// devolve uma linha por lei, com o recorte que o edital der (artigos, ou capítulo e seção). Vale para qualquer
// concurso: escrevente, magistratura, procuradoria. Leitura mecânica, sem IA: só entra o que está escrito.
// Quando o edital não cita a lei de uma disciplina («Direito Civil: posse, propriedade…»), o código dela entra à
// parte, como SUGESTÃO da disciplina, nunca misturado com o que foi citado.
import { CATALOGO_LEIS } from "./legis.js";

const comCaixa = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[–—]/g, "-").replace(/[ \t\u00a0]+/g, " ");
const norm = (x) => comCaixa(x).toLowerCase();

// Leis chamadas pelo nome. As que estão no catálogo usam o endereço dele; as outras são achadas pelo número.
export const LEIS_CONHECIDAS = [
  { nome: "CPP", re: /codigo de processo penal(?! militar)|\bcpp\b/ },
  { nome: "CPC", re: /codigo de processo civil|\bcpc\b/ },
  { nome: "CP", re: /codigo penal(?! militar)|\bcp\b/ },
  { nome: "DL 1.001/1969", titulo: "Código Penal Militar", re: /codigo penal militar|\bcpm\b/ },
  { nome: "DL 1.002/1969", titulo: "Código de Processo Penal Militar", re: /codigo de processo penal militar|\bcppm\b/ },
  { nome: "Lei 10.826/2003", titulo: "Estatuto do Desarmamento", re: /estatuto do desarmamento/ },
  { nome: "Lei 12.846/2013", titulo: "Lei Anticorrupção", re: /lei anticorrupcao/ },
  { nome: "Lei 9.605/1998", titulo: "Lei de Crimes Ambientais", re: /lei d[eo]s? crimes ambientais/ },
  { nome: "CC", re: /codigo civil|\bcc\b/ },
  { nome: "CF", re: /constituicao (?:federal|da republica(?: federativa do brasil)?|de 1988)(?: de 1988)?|constituicao(?= ?:)|\bcrfb\b|\bcf\b/ },
  { nome: "CDC", re: /codigo de (?:protecao e )?defesa do consumidor|\bcdc\b/ },
  { nome: "CTN", re: /codigo tributario nacional|\bctn\b/ },
  { nome: "CLT", re: /consolidacao das leis do trabalho|\bclt\b/ },
  { nome: "DL 4.657/1942", titulo: "Lei de Introdução às Normas do Direito Brasileiro", re: /lei de introducao (?:as normas do direito brasileiro|ao codigo civil)|\blindb\b/ },
  { nome: "Lei 8.069/1990", titulo: "Estatuto da Criança e do Adolescente", re: /estatuto da crianca e do adolescente|\beca\b/ },
  { nome: "Lei 7.210/1984", titulo: "Lei de Execução Penal", re: /lei de execuca?o(?:es)? pena(?:l|is)|\blep\b/ },
  { nome: "Lei 10.741/2003", titulo: "Estatuto da Pessoa Idosa", re: /estatuto d(?:o idoso|a pessoa idosa)/ },
  { nome: "Lei 13.146/2015", re: /estatuto da pessoa com deficiencia|lei brasileira de inclusao/ },
  { nome: "Lei 11.340/2006", titulo: "Lei Maria da Penha", re: /lei maria da penha/ },
  { nome: "Lei 11.343/2006", titulo: "Lei de Drogas", re: /lei (?:de|anti) ?drogas/ },
  { nome: "Lei 8.072/1990", titulo: "Lei dos Crimes Hediondos", re: /lei d[eo]s? crimes hediondos/ },
  { nome: "Lei 13.869/2019", titulo: "Lei de Abuso de Autoridade", re: /lei d[eo] abuso de autoridade/ },
  { nome: "Lei 12.850/2013", titulo: "Lei das Organizações Criminosas", re: /lei d[ae]s? organizac(?:ao|oes) criminosas?/ },
  { nome: "Lei 8.429/1992", re: /lei de improbidade/ },
  { nome: "Lei 14.133/2021", re: /(?:nova )?lei de licitacoes/ },
  { nome: "Lei 12.016/2009", titulo: "Lei do Mandado de Segurança", re: /lei do mandado de seguranca/ },
  { nome: "Lei 7.347/1985", titulo: "Lei da Ação Civil Pública", re: /lei da acao civil publica/ },
  { nome: "Lei 11.101/2005", titulo: "Recuperação Judicial e Falência", re: /lei de (?:falencias?|recuperacao)/ },
  { nome: "Lei 6.404/1976", titulo: "Lei das Sociedades por Ações", re: /lei das (?:s\.? ?\/?a\.?|sociedades (?:por acoes|anonimas))/ },
  { nome: "Lei 8.245/1991", titulo: "Lei do Inquilinato", re: /lei do inquilinato|lei de locac(?:ao|oes)/ },
  { nome: "Lei 6.015/1973", titulo: "Lei de Registros Públicos", re: /lei d[eo]s? registros publicos/ },
  { nome: "Lei 6.830/1980", titulo: "Lei de Execução Fiscal", re: /lei de execuca?o(?:es)? fisca(?:l|is)/ },
  { nome: "Lei 9.784/1999", titulo: "Processo Administrativo Federal", re: /lei d[eo] processo administrativo federal/ },
  { nome: "Lei 13.709/2018", titulo: "Lei Geral de Proteção de Dados", re: /lei geral de protecao de dados|\blgpd\b/ },
  { nome: "Lei 12.527/2011", titulo: "Lei de Acesso à Informação", re: /lei de acesso a informac(?:ao|oes)/ },
  { nome: "LC 101/2000", titulo: "Lei de Responsabilidade Fiscal", re: /lei de responsabilidade fiscal/ },
  { nome: "LC 35/1979", titulo: "Lei Orgânica da Magistratura Nacional", re: /lei organica da magistratura|\bloman\b/ },
  { nome: "Lei 10.257/2001", titulo: "Estatuto da Cidade", re: /estatuto da cidade/ },
  { nome: "Lei 4.737/1965", titulo: "Código Eleitoral", re: /codigo eleitoral/ },
  { nome: "Lei 9.503/1997", titulo: "Código de Trânsito Brasileiro", re: /codigo de transito|\bctb\b/ },
];
// Código de cada disciplina, só para SUGERIR quando o edital não citou.
const BASE = [
  [/process\w*.*penal/, ["CPP"]], [/process\w*.*civil/, ["CPC"]], [/^(?!.*(?:process|militar)).*penal/, ["CP"]], [/^(?!.*process).*direito civil/, ["CC"]],
  [/constitucional/, ["CF"]], [/consumidor/, ["CDC"]], [/tributari/, ["CTN"]], [/crianca/, ["Lei 8.069/1990"]], [/eleitoral/, ["Lei 4.737/1965"]],
  [/^(?!.*process).*trabalh/, ["CLT"]], [/administrativ/, ["Lei 14.133/2021", "Lei 8.429/1992"]], [/empresarial|comercial/, ["Lei 11.101/2005"]],
];

export function tituloDaLei(nome) {
  const c = CATALOGO_LEIS.find((x) => x.nome === nome) || LEIS_CONHECIDAS.find((x) => x.nome === nome && x.titulo);
  return c ? c.titulo : null;
}

const ROM = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const deRomano = (r) => [...r].reduce((s, ch, i, a) => s + (ROM[a[i + 1]] > ROM[ch] ? -ROM[ch] : ROM[ch]), 0);
const paraRomano = (n) => [[90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]].reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, "");
// Separador entre itens: um caractere ou palavra por vez, com limite (sem espaço opcional dos dois lados, que
// fazia a busca explodir em texto sujo).
const SEP = String.raw`(?:[ ,;-]|\b(?:e|ao?|ate)\b){1,8}`;
const ROMS = String.raw`[ivxlc]+(?![a-z])`;
const RX_PARTE = String.raw`\b(titulo|capitulo|subsec(?:ao|oes)|sec(?:ao|oes))s? (${ROMS}(?:${SEP}${ROMS}){0,40})|\bparte (geral|especial)\b|\blivro (${ROMS})`;
const TIPOS = "lei complementar|lei|lc|decreto-lei|decreto lei|dl|decreto|medida provisoria|emenda constitucional|ec|resolucao|portaria|instrucao normativa|provimento|sumulas?(?: vinculantes?)?";
const RX_NUM = String.raw`\b(${TIPOS})((?: (?!n[ .ºo°]|no )[a-z]{2,12}){0,4}) ?(?:n ?[.ºo°]* ?)?(\d{1,3}(?:\.\d{3})+(?:-\d)?|\d+)(?: ?\/ ?(\d{4}|\d{2})(?!\d)|,? de \d{1,2}[ºo°]?(?: de [a-z]+ de |[./]\d{1,2}[./])(\d{4}))?`;
const PREF = { "medida provisoria": "MP", "emenda constitucional": "EC", ec: "EC", decreto: "Decreto", portaria: "Portaria", "instrucao normativa": "IN", provimento: "Provimento", resolucao: "Res." };
const NIVEL = { titulo: 2, capitulo: 3, sec: 4, subsec: 5 };
const EXCECAO = "(?:exceto|excetuad|salvo|exclu[ií]|excluind|ressalvad|a excecao d|com excecao d)";

const anoCheio = (a) => (!a ? "" : a.length === 4 ? a : String(+a <= 35 ? 2000 + +a : 1900 + +a));
const milhar = (n) => String(n).replace(/\D/g, "").replace(/\B(?=(\d{3})+$)/g, ".");

// Lê a lista que vem depois de «art.»: «5º, incisos I a X, 37, 40 e 41», «127, caput, a 130», «311-A».
// Inciso, parágrafo, alínea e caput são pulados (o artigo entra inteiro). Devolve { arts, f, pendente }.
function lerArtigos(t, ini) {
  const out = [];
  let p = ini, f = ini, faixa = false, sep = true, pendente = false;
  const come = (re) => { re.lastIndex = p; const m = re.exec(t); if (m) p = re.lastIndex; return m; };
  for (;;) {
    let m;
    if (come(/ +/y)) continue;
    if (come(/[,;]|(?:e|do|os?|arts?|artigos?)\b\.?/y)) { sep = true; continue; }
    if (out.length && come(/(?:ao?|ate)\b|-/y)) { faixa = true; sep = true; continue; }
    if (sep && (m = come(/(\d{1,3}\.\d{3}(?!\d)|\d{1,4}(?!\d|\.\d|\/))[ºo°]?(-[a-z](?![a-z]))?/y))) {
      const n = (m[1] + (m[2] || "")).toUpperCase();
      if (faixa) out[out.length - 1] = [out[out.length - 1][0], n]; else out.push([n]);
      faixa = sep = false; f = p; continue;
    }
    if (out.length && (come(/caput\b|paragrafo unico\b|§+ ?\d+[ºo°]?(?:-[a-z]\b)?(?: ?(?:e|ao?|-) ?§? ?\d+[ºo°]?)?/y)
      || come(/(?:alineas?|als?\.) ?["'“‘]?[a-z]["'”’]?\)?(?:(?:, ?| e | a )["'“‘]?[a-z]["'”’]?\)?(?![a-z]))*/y)
      || come(/(?:(?:respectiv|seu)[oa]?s? )?(?:incisos?|incs?\.?|itens?|paragrafos|alineas) ?|\([^()\d]{1,40}\)/y)
      || come(/[ivxl]+(?![a-z])(?:-[a-z]\b)?(?:(?:, ?| e | ao? | ate |-)[ivxl]+(?![a-z]))*/y))) { faixa = false; f = p; continue; }
    if (faixa) pendente = /^ *(?:\n|$)/.test(t.slice(p));
    break;
  }
  return { arts: out.map((x) => x.map((n) => n).join("-")), f, pendente };
}
function listaDeRomanos(s) {
  const out = [];
  for (const [, sep, r] of s.matchAll(new RegExp(`(${SEP})?(${ROMS})`, "g"))) {
    const n = deRomano(r);
    if (sep && /\ba\b|\bao\b|\bate\b|-/.test(sep) && out.length) for (let k = deRomano(out[out.length - 1].toLowerCase()) + 1; k < n; k++) out.push(paraRomano(k));
    out.push(paraRomano(n));
  }
  return [...new Set(out)];
}

const ESTADOS = "sao paulo|minas gerais|rio de janeiro|rio grande do (?:sul|norte)|espirito santo|santa catarina|parana|bahia|goias|mato grosso|pernambuco|ceara|para|paraiba|piaui|maranhao|alagoas|sergipe|amazonas|acre|rondonia|roraima|amapa|tocantins";
// Normas sem busca automática (e, por isso, sem confusão com a lei citada antes delas).
const NORMAS_LOCAIS = [
  { nome: "Constituição Estadual", re: new RegExp(`constituicao (?:estadual|paulista|mineira|do estado(?: d[eoa]s? (?:${ESTADOS}))?|d[eoa] (?:${ESTADOS}))`) },
  { nome: "Lei Orgânica", re: /lei organica (?:municipal|do municipio|do distrito federal)/ },
  { nome: "Código de Normas", re: /codigo de normas(?: (?:de servico )?da corregedoria(?: geral)?(?: da justica)?)?/ },
];

// Marcas de lei no texto, na ordem, sem sobreposição. `t` minúsculo e `T` com as maiúsculas do original (siglas).
function marcasDeLei(t, T, { sp }) {
  const m = [];
  for (const x of t.matchAll(new RegExp(RX_NUM, "g"))) {
    const [tudo, tipo, palavras, num, a1, a2] = x, f = x.index + tudo.length;
    const ano = anoCheio(a1 || a2), quem = palavras.trim().split(" ").filter(Boolean);
    if (/^sumula/.test(tipo)) { m.push({ i: x.index, f, nome: "", oculta: true }); continue; }
    const lei = /^(?:lei|lc|dl|decreto.lei)/.test(tipo), n = /-\d$/.test(num) ? num : milhar(num);
    // «lei» só aceita qualificador de lei: «lei penal no tempo 2» não é citação.
    if (lei && quem.some((q) => !/^(?:federal|estadual|municipal|distrital|complementar|ordinaria|organica|delegada)$/.test(q))) continue;
    if (!ano && +n.replace(/\D/g, "") < 100) continue; // «Lei 1» solto não é citação de lei
    const org = lei ? "" : quem.filter((q) => q.length <= 7 && !/^(?:d[aoe]s?|n[ao]|federal|geral|estadual)$/.test(q)).slice(-1).join("").toUpperCase();
    const pref = lei ? (tipo === "lei complementar" || tipo === "lc" || quem.includes("complementar") ? "LC" : tipo === "lei" ? "Lei" : "DL") : [PREF[tipo], org].filter(Boolean).join(" ");
    const c = CATALOGO_LEIS.concat(LEIS_CONHECIDAS).find((l) => (ano ? l.nome === `${pref} ${n}/${ano}` : l.nome.startsWith(`${pref} ${n}/`)));
    const oficial = { "Lei 10.406/2002": "CC", "Lei 13.105/2015": "CPC", "Lei 8.078/1990": "CDC", "Lei 5.172/1966": "CTN", "DL 2.848/1940": "CP", "DL 3.689/1941": "CPP", "DL 5.452/1943": "CLT" };
    const nome = c ? c.nome : `${pref} ${n}${ano ? "/" + ano : ""}`;
    m.push({ i: x.index, f, nome: oficial[nome] || nome, local: quem.some((q) => /^(?:estadual|municipal|distrital)$/.test(q)) || /^,? ?d[oe] (?:municipio|estado)\b/.test(t.slice(f, f + 20)) });
  }
  const nomes = [...LEIS_CONHECIDAS, ...NORMAS_LOCAIS.map((l) => ({ ...l, local: true }))];
  if (sp) nomes.push({ nome: "NSCGJ", re: /normas (?:judiciais )?(?:de servico )?da corregedoria(?: geral)?(?: da justica)?|\bnscgj\b/ }, { nome: "Regimento Interno TJSP", re: /regimento interno(?: do (?:tribunal de justica|tjsp))?/ });
  else nomes.push({ nome: "Normas da Corregedoria", local: true, re: /normas (?:de servico )?da corregedoria/ }, { nome: "Regimento Interno", local: true, re: /regimento interno/ });
  for (const l of nomes) for (const x of t.matchAll(new RegExp(l.re.source, "g"))) {
    const f = x.index + x[0].length;
    // Sigla só em maiúsculas e sozinha: «cf. artigo 3» e «CP/M» não são a Constituição nem o Código Penal.
    if (/^[a-z]{2,6}$/.test(x[0]) && (T.slice(x.index, f) !== x[0].toUpperCase() || /^\/[a-z]\b/.test(t.slice(f)))) continue;
    m.push({ i: x.index, f, nome: l.nome, local: l.local });
  }
  m.sort((a, b) => a.i - b.i || b.f - a.f);
  return m.filter((x, k) => !m.slice(0, k).some((y) => y.i <= x.i && y.f >= x.f && (y.i !== x.i || y.f !== x.f || y.nome !== x.nome)));
}

// Entre a lei e o artigo há assunto novo? («1 Lei 8.072/1990. 2 Crimes contra a administração (arts. 312…)»)
// Aí o artigo não é dela: melhor não recortar do que recortar errado.
// `V` é o mesmo trecho com as maiúsculas. Outra norma no meio («…; ECA, arts.», «; Convenção de Mérida, arts.»)
// aparece como sigla ou nome próprio. O que vem logo após a lei, antes do primeiro artigo, é a descrição dela.
function outraNorma(V, jaLeu) {
  let v = V.replace(/\([^()]*\)/g, " ");
  if (!jaLeu) v = v.replace(/^[^,;.\n]*/, " ");
  return v.split(/[,;:.()\n]| - /).some((seg) => {
    const s = seg.trim().replace(/^(?:[Ee]|bem como|[Tt]ambem) /, "");
    if (!s || /^D[aeo]s?\b/.test(s)) return false; // «Dos crimes contra a pessoa»: divisão da própria lei
    return s.split(/[\s/]+/).some((w) => /^[A-Z]/.test(w) && !/^[IVXLC]+$/.test(w) && !/^(?:E|O|Os|A|As|Tomo|Partes?|Livros?|Titulos?|Capitulos?|Sec(?:ao|oes)|Subsec(?:ao|oes)|Anexos?|Geral|Especial|Tambem|Com|No|Na|Nos|Nas|Seus?)$/i.test(w));
  });
}
function assuntoNovo(vao) {
  if (/\. ?\d{1,2}(?:\.\d{1,2})*\.? [a-z]/.test(vao)) return true;
  const k = vao.lastIndexOf("\n");
  return k >= 0 && !/^[\s\d.,;:()-]*(?:(?:e|tambem|os?|nos?|dos?|seus?|tomo [ivx]+)\b[\s,;:()-]*)*$/.test(vao.slice(k));
}

// Lê um texto corrido (uma disciplina) → Map nome → { nome, artigos:[], partes:[], local, aviso }
export function leisNoTexto(texto, { sp = false } = {}) {
  const T = comCaixa(texto).replace(/\n+/g, " \n ").replace(/ +/g, " "), t = T.toLowerCase();
  const leis = marcasDeLei(t, T, { sp });
  const res = new Map();
  for (const l of leis) { if (l.oculta) continue; const r = res.get(l.nome) || { nome: l.nome, artigos: [], partes: [], local: false, aviso: "" }; r.local = r.local || !!l.local; res.set(l.nome, r); }
  const marcas = [];
  let ate = 0;
  for (const x of t.matchAll(/\b(?:arts?\.?|artigos?)(?= ?\d| os? ?\d)/g)) {
    if (x.index < ate || leis.some((l) => x.index >= l.i && x.index < l.f)) continue;
    const l = lerArtigos(t, x.index + x[0].length);
    if (!l.arts.length) continue;
    ate = l.f;
    const antes = t.slice(Math.max(0, x.index - 45), x.index), depois = t.slice(l.f, l.f + 25);
    marcas.push({ i: x.index, f: l.f, arts: l.arts, pendente: l.pendente, fora: new RegExp(EXCECAO + "[^.;\\n]{0,20}$").test(antes), excecao: new RegExp("^[ ,;()]*" + EXCECAO).test(depois), resto: /^ ?(?:e )?(?:ss\b|segs?\b|seguintes)|^[ ,;]*(?:e )?\d+\/\d/.test(depois) });
  }
  for (const x of t.matchAll(new RegExp(RX_PARTE, "g"))) marcas.push({ i: x.index, f: x.index + x[0].length, nivel: x[3] ? 0 : x[4] ? 1 : NIVEL[x[1].replace(/(?:ao|oes)$/, "")], vals: x[3] ? ["Parte " + x[3][0].toUpperCase() + x[3].slice(1)] : x[4] ? ["Livro " + paraRomano(deRomano(x[4]))] : listaDeRomanos(x[2]) });
  marcas.sort((a, b) => a.i - b.i);
  // «Título II do Livro I da Parte Especial»: de baixo para cima; vira Parte > Livro > Título.
  for (let a = 0; a < marcas.length; a++) {
    let b = a;
    while (marcas[b + 1] && marcas[b].nivel != null && marcas[b + 1].nivel != null && marcas[b + 1].nivel < marcas[b].nivel && /^ ?d[ao] ?$/.test(t.slice(marcas[b].f, marcas[b + 1].i))) b++;
    if (b === a) continue;
    const i = marcas[a].i, f = marcas[b].f;
    marcas.splice(a, b - a + 1, ...marcas.slice(a, b + 1).reverse().map((m) => ({ ...m, i, f })));
    a = b;
  }
  let cur = {}, dono = null, ult = null;
  const fimDe = new Map(); // até onde a leitura de cada lei já chegou
  for (const m of marcas) {
    // «Artigos 1º a 13 da Lei 13.146»: vale a lei que vem logo depois; senão, a última citada antes.
    const depois = leis.find((l) => l.i >= m.f && /^\)?,? ?(?:tod[oa]s )?(?:d[aeo]s? )(?:estatuto )?$/.test(t.slice(m.f, l.i)));
    const lei = depois || [...leis].reverse().find((l) => l.f <= m.i);
    if (!lei) continue;
    if (lei.oculta) { // «CF, arts. 5º a 17; Súmula 11; arts. 37 a 41»: não é da súmula nem se sabe de quem é
      const v = [...leis].reverse().find((l) => l.f <= m.i && !l.oculta);
      if (v) res.get(v.nome).solto = true;
      continue;
    }
    const r = res.get(lei.nome);
    const de = Math.max(lei.f, fimDe.get(lei) || 0);
    if (!depois && (assuntoNovo(t.slice(de, m.i)) || outraNorma(T.slice(de, m.i), de > lei.f))) { r.solto = true; continue; }
    fimDe.set(lei, m.f);
    if (m.fora) { r.aviso = "O edital exclui parte dos artigos: confira."; continue; }
    if (m.excecao) r.aviso = "O edital exclui parte dos artigos: confira.";
    if (m.resto) r.aviso = r.aviso || "A lista de artigos do edital não foi lida até o fim: confira.";
    if (m.pendente) { r.aviso = "O intervalo de artigos está cortado no edital: confira."; r.cortado = true; continue; }
    if (m.arts) { r.artigos.push(...m.arts); continue; }
    if (dono !== r) { cur = {}; dono = r; ult = null; }
    const pai = { ...cur };
    for (const k of Object.keys(cur)) if (+k >= m.nivel) delete cur[k];
    const refina = ult && Object.keys(pai).length === Object.keys(cur).length; // desceu um nível: detalha o que acabou de entrar
    cur[m.nivel] = m.vals;
    if (refina) r.partes[r.partes.indexOf(ult)] = ult = { ...cur };
    else r.partes.push((ult = { ...cur }));
  }
  for (const r of res.values()) {
    if (r.cortado) { r.artigos = []; r.partes = []; } // na dúvida, a lei inteira
    else if (r.solto && !r.aviso && (r.artigos.length || r.partes.length)) r.aviso = "O edital cita outros artigos sem dizer de qual lei: confira.";
  }
  return res;
}

export const resumoPartes = (partes) => partes.map((p) => {
  const pl = (n, s, q) => `${n.length > 1 ? q : s} ${n.length > 2 && deRomano(n[n.length - 1].toLowerCase()) - deRomano(n[0].toLowerCase()) === n.length - 1 ? `${n[0]} a ${n[n.length - 1]}` : n.join(", ")}`;
  return [p[0] && p[0][0], p[1] && p[1][0], p[2] && pl(p[2], "Tít.", "Títs."), p[3] && pl(p[3], "Cap.", "Caps."), p[4] && pl(p[4], "Seção", "Seções"), p[5] && pl(p[5], "Subseção", "Subseções")].filter(Boolean).join(", ");
}).join("; ");

// Cada lei citada no edital do concurso ativo: { nome, titulo, grupo, disciplinaId, artigos, partes, resumo, local } e,
// à parte, as sugeridas pela disciplina.
export function leisDoEdital(st) {
  const tops = st.topicos || [];
  // O conteúdo oficial (Edital › conferir com o oficial) também conta, na disciplina de mesmo nome.
  const oficial = ((st.editalOficial && st.editalOficial.itens) || []).filter((i) => i && i.ref && !i.ignorado);
  const discs = [...(st.disciplinas || [])];
  for (const i of oficial) if (i.disciplina && !discs.some((d) => norm(d.nome).trim() === norm(i.disciplina).trim())) discs.push({ id: null, nome: i.disciplina, soOficial: true });
  const tudo = norm([st.concurso && [st.concurso.nome, st.concurso.orgao, st.concurso.cargo, st.concurso.banca].join(" "), ...discs.map((d) => d.nome), ...tops.map((t) => t.nome), ...oficial.map((i) => i.ref)].join(" "));
  const sp = /tjsp|tj-sp|tj\/sp|tribunal de justica (?:do estado )?de sao paulo|estado de sao paulo/.test(tudo);
  const citadas = new Map();
  for (const d of discs) {
    const texto = [d.nome, ...tops.filter((t) => d.id && t.disciplinaId === d.id).map((t) => t.nome), ...oficial.filter((i) => norm(i.disciplina).trim() === norm(d.nome).trim()).map((i) => i.ref)].join("\n");
    for (const r of leisNoTexto(texto, { sp }).values()) {
      const ja = citadas.get(r.nome);
      if (!ja) { citadas.set(r.nome, { ...r, grupo: d.nome, disciplinaId: d.id, discs: [d.id], inteira: !r.artigos.length && !r.partes.length }); continue; }
      ja.discs.push(d.id);
      ja.inteira = ja.inteira || (!r.artigos.length && !r.partes.length);
      ja.artigos = [...ja.artigos, ...r.artigos]; ja.partes = [...ja.partes, ...r.partes]; ja.local = ja.local || r.local; ja.aviso = ja.aviso || r.aviso;
    }
  }
  const pronta = (r) => {
    const o = { nome: r.nome, titulo: tituloDaLei(r.nome) || r.nome, grupo: r.grupo, disciplinaId: r.disciplinaId, local: !!r.local, aviso: r.aviso || "" };
    if (!r.inteira) {
      if (r.artigos.length) o.artigos = [...new Set(r.artigos)].join(", ");
      if (r.partes.length) o.partes = [...new Map(r.partes.map((p) => [JSON.stringify(p), p])).values()];
      o.resumo = [o.artigos ? `Arts. ${o.artigos.replace(/(\d)-(?=\d)/g, "$1 a ")}` : "", o.partes ? resumoPartes(o.partes) : ""].filter(Boolean).join("; ");
    }
    return o;
  };
  const jaCita = new Set([...citadas.values()].flatMap((r) => r.discs));
  const sugeridas = [];
  for (const d of discs) if (!d.soOficial) for (const [re, nomes] of BASE) {
    // O código da disciplina é sugerido mesmo que ela cite leis avulsas; onde não há um código só (Administrativo), não.
    if (!re.test(norm(d.nome)) || (nomes.length > 1 && jaCita.has(d.id))) continue;
    for (const n of nomes) if (!citadas.has(n) && !sugeridas.some((s) => s.nome === n)) sugeridas.push(pronta({ nome: n, grupo: d.nome, disciplinaId: d.id, inteira: true }));
    break;
  }
  return { citadas: [...citadas.values()].map(pronta), sugeridas };
}

// Endereços prováveis de uma lei FEDERAL no Planalto, pelo número e pelo ano. Quem busca confere se a página é
// mesmo a daquela lei (legis-fontes.js) antes de aceitar.
export function enderecosDaLei(nome) {
  const c = CATALOGO_LEIS.find((x) => x.nome === nome);
  if (c) return [c.url];
  const m = String(nome || "").match(/^(Lei|LC|DL) ([\d.]+)\/(\d{4})$/);
  if (!m) return [];
  const B = "https://www.planalto.gov.br/ccivil_03/", n = m[2].replace(/\D/g, ""), a = +m[3];
  if (m[1] === "LC") return [`${B}leis/lcp/lcp${n}.htm`];
  if (m[1] === "DL") return [`${B}decreto-lei/del${n}compilado.htm`, `${B}decreto-lei/del${n}.htm`];
  if (a >= 2004) {
    const ini = a <= 2006 ? 2004 : 2007 + 4 * Math.floor((a - 2007) / 4), base = `${B}_ato${ini}-${a <= 2006 ? 2006 : ini + 3}/${a}/lei/l${n}`;
    return [`${base}.htm`, `${base}compilado.htm`];
  }
  // Cada época tem a sua pasta; em 2003 o arquivo leva o ponto do milhar (l10.741.htm).
  if (a === 2003) return [`${B}leis/2003/l${milhar(n)}.htm`, `${B}leis/2003/l${milhar(n)}compilado.htm`, `${B}leis/2003/l${n}.htm`];
  if (a === 2002) return [`${B}leis/2002/l${n}.htm`, `${B}leis/2002/l${n}compilada.htm`];
  if (a === 2001) return [`${B}leis/leis_2001/l${n}.htm`, `${B}leis/leis_2001/l${n}compilado.htm`];
  const dec = a < 1950 ? "" : a < 1970 ? "1950-1969" : a < 1980 ? "1970-1979" : a < 1989 ? "1980-1988" : a < 1995 ? "1989_1994" : "";
  return [`${B}leis/l${n}.htm`, `${B}leis/l${n}compilado.htm`, dec && `${B}leis/${dec}/l${n}.htm`, `${B}leis/l${n}cons.htm`].filter(Boolean);
}

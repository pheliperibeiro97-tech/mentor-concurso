// AS LEIS QUE O EDITAL DO ALUNO COBRA (F76). Lê o edital já cadastrado no concurso ativo (disciplinas e tópicos) e
// devolve uma linha por lei, com o recorte que o edital der (artigos, ou capítulo e seção). Vale para qualquer
// concurso: escrevente, magistratura, procuradoria. Leitura mecânica, sem IA: só entra o que está escrito.
// Quando o edital não cita a lei de uma disciplina («Direito Civil: posse, propriedade…»), o código dela entra à
// parte, como SUGESTÃO da disciplina, nunca misturado com o que foi citado.
import { CATALOGO_LEIS } from "./legis.js";

const norm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[–—]/g, "-").replace(/[ \t\u00a0]+/g, " ");

// Leis chamadas pelo nome. As que estão no catálogo usam o endereço dele; as outras são achadas pelo número.
export const LEIS_CONHECIDAS = [
  { nome: "CPP", re: /codigo de processo penal(?! militar)|\bcpp\b/ },
  { nome: "CPC", re: /codigo de processo civil|\bcpc\b/ },
  { nome: "CP", re: /codigo penal(?! militar)|\bcp\b/ },
  { nome: "CC", re: /codigo civil/ },
  { nome: "CF", re: /constituicao (?:federal|da republica)|\bcrfb\b|\bcf\b/ },
  { nome: "CDC", re: /codigo de (?:protecao e )?defesa do consumidor|\bcdc\b/ },
  { nome: "CTN", re: /codigo tributario nacional|\bctn\b/ },
  { nome: "CLT", re: /consolidacao das leis do trabalho|\bclt\b/ },
  { nome: "DL 4.657/1942", titulo: "Lei de Introdução às Normas do Direito Brasileiro", re: /lei de introducao (?:as normas do direito brasileiro|ao codigo civil)|\blindb\b/ },
  { nome: "Lei 8.069/1990", titulo: "Estatuto da Criança e do Adolescente", re: /estatuto da crianca e do adolescente/ },
  { nome: "Lei 7.210/1984", titulo: "Lei de Execução Penal", re: /lei de execuca?o(?:es)? pena(?:l|is)/ },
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
  { nome: "Lei 9.503/1997", titulo: "Código de Trânsito Brasileiro", re: /codigo de transito/ },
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
const SEP = String.raw`(?: ?(?:,|;|-|\be\b|\bao?\b|\bate\b) ?)`;
const ITEM = String.raw`(?:\d{1,3}\.\d{3}(?!\d)|\d{1,4}(?!\d|\.\d))[ºo°]?(?:-[a-z](?![a-z]))?`;
const RX_ARTS = String.raw`\b(?:arts?\.?|artigos?) ?(${ITEM}(?:${SEP}+(?:(?:do|os?|arts?\.?|artigos?) )*${ITEM})*)`;
const ROMS = String.raw`[ivxlc]+(?![a-z])`;
const RX_PARTE = String.raw`\b(titulo|capitulo|subsec(?:ao|oes)|sec(?:ao|oes))s? (${ROMS}(?:${SEP}+${ROMS})*)|\bparte (geral|especial)\b|\blivro (${ROMS})`;
const RX_NUM = String.raw`\b(lei complementar|lei|lc|decreto-lei|decreto lei|dl|resolucao)((?: (?:do|da|federal|estadual|municipal|distrital|complementar|ordinaria|tjsp|cnj|stj|stf))*) ?(?:n ?[.ºo°]* ?)?(\d{1,3}(?:\.\d{3})+|\d+)(?: ?\/ ?(\d{4}|\d{2})(?!\d)|,? de \d{1,2}[ºo°]?(?: de [a-z]+ de |[./]\d{1,2}[./])(\d{4}))?`;
const NIVEL = { titulo: 2, capitulo: 3, sec: 4, subsec: 5 };

const anoCheio = (a) => (!a ? "" : a.length === 4 ? a : String(+a <= 35 ? 2000 + +a : 1900 + +a));
const milhar = (n) => String(n).replace(/\D/g, "").replace(/\B(?=(\d{3})+$)/g, ".");

// «293 a 305; 307; 311-A» → «293-305, 307, 311-A»
function listaDeArtigos(s) {
  const itens = [...s.matchAll(new RegExp(`(${SEP}*)(?:(?:do|os?|arts?\\.?|artigos?) )*(${ITEM})`, "g"))];
  const out = [];
  for (const [, sep, it] of itens) {
    const n = it.replace(/[º°]|(?<=\d)o/g, "").toUpperCase();
    if (/\bao?\b|\bate\b|-/.test(sep) && out.length && !out[out.length - 1].includes("–")) out[out.length - 1] += "–" + n;
    else out.push(n);
  }
  return out.map((x) => x.replace("–", "-"));
}
function listaDeRomanos(s) {
  const out = [];
  for (const [, sep, r] of s.matchAll(new RegExp(`(${SEP}*)(${ROMS})`, "g"))) {
    const n = deRomano(r);
    if (/\ba\b|\bao\b|\bate\b|-/.test(sep) && out.length) for (let k = deRomano(out[out.length - 1].toLowerCase()) + 1; k < n; k++) out.push(paraRomano(k));
    out.push(paraRomano(n));
  }
  return [...new Set(out)];
}

// Marcas de lei no texto, na ordem, sem sobreposição.
function marcasDeLei(t, { sp }) {
  const m = [];
  for (const x of t.matchAll(new RegExp(RX_NUM, "g"))) {
    const [tudo, tipo, quem, num, a1, a2] = x;
    const ano = anoCheio(a1 || a2), n = milhar(num), res = tipo === "resolucao";
    const pref = res ? `Res. ${(quem.match(/tjsp|cnj|stj|stf/) || [""])[0].toUpperCase()}`.trim() : tipo === "lei complementar" || tipo === "lc" || / complementar/.test(quem) ? "LC" : /^(?:dl|decreto)/.test(tipo) ? "DL" : "Lei";
    if (!ano && +n.replace(/\D/g, "") < 100 && pref === "Lei") continue; // «Lei 1» solto não é citação de lei
    const c = CATALOGO_LEIS.concat(LEIS_CONHECIDAS).find((l) => (ano ? l.nome === `${pref} ${n}/${ano}` : l.nome.startsWith(`${pref} ${n}/`)));
    const oficial = { "Lei 10.406/2002": "CC", "Lei 13.105/2015": "CPC", "Lei 8.078/1990": "CDC", "Lei 5.172/1966": "CTN", "DL 2.848/1940": "CP", "DL 3.689/1941": "CPP", "DL 5.452/1943": "CLT" };
    const nome = c ? c.nome : `${pref} ${n}${ano ? "/" + ano : ""}`;
    m.push({ i: x.index, f: x.index + tudo.length, nome: oficial[nome] || nome, local: /estadual|municipal|distrital/.test(quem) });
  }
  const nomes = [...LEIS_CONHECIDAS];
  if (sp) nomes.push({ nome: "NSCGJ", re: /normas (?:judiciais )?(?:de servico )?da corregedoria(?: geral)?(?: da justica)?|\bnscgj\b/ }, { nome: "Regimento Interno TJSP", re: /regimento interno(?: do (?:tribunal de justica|tjsp))?/ });
  for (const l of nomes) for (const x of t.matchAll(new RegExp(l.re.source, "g"))) m.push({ i: x.index, f: x.index + x[0].length, nome: l.nome });
  m.sort((a, b) => a.i - b.i || b.f - a.f);
  return m.filter((x, k) => !m.slice(0, k).some((y) => y.i <= x.i && y.f >= x.f && (y.i !== x.i || y.f !== x.f || y.nome !== x.nome)) || false);
}

// Lê um texto corrido (uma disciplina) → Map nome → { nome, artigos:[], partes:[], local }
export function leisNoTexto(texto, { sp = false } = {}) {
  const t = norm(texto).replace(/\n+/g, " \n ").replace(/ +/g, " ");
  const leis = marcasDeLei(t, { sp });
  const res = new Map();
  for (const l of leis) { const r = res.get(l.nome) || { nome: l.nome, artigos: [], partes: [], local: false }; r.local = r.local || !!l.local; res.set(l.nome, r); }
  const marcas = [];
  for (const x of t.matchAll(new RegExp(RX_ARTS, "g"))) if (!leis.some((l) => x.index >= l.i && x.index < l.f)) marcas.push({ i: x.index, f: x.index + x[0].length, arts: listaDeArtigos(x[1]) });
  for (const x of t.matchAll(new RegExp(RX_PARTE, "g"))) marcas.push({ i: x.index, f: x.index + x[0].length, nivel: x[3] || x[4] ? 1 : NIVEL[x[1].replace(/(?:ao|oes)$/, "")], vals: x[3] ? ["Parte " + x[3][0].toUpperCase() + x[3].slice(1)] : x[4] ? ["Livro " + paraRomano(deRomano(x[4]))] : listaDeRomanos(x[2]) });
  marcas.sort((a, b) => a.i - b.i);
  let cur = {}, dono = null, ult = null, fimAnt = 0;
  for (const m of marcas) {
    // «Artigos 1º a 13 da Lei 13.146»: vale a lei que vem logo depois; senão, a última citada antes.
    const depois = leis.find((l) => l.i >= m.f && /^\)?,? ?(?:tod[oa]s )?(?:d[aeo]s? )(?:estatuto )?$/.test(t.slice(m.f, l.i)));
    const antes = [...leis].reverse().find((l) => l.f <= m.i);
    const lei = depois || antes;
    if (!lei) continue;
    const r = res.get(lei.nome);
    if (m.arts) { r.artigos.push(...m.arts); continue; }
    if (dono !== r) { cur = {}; dono = r; ult = null; }
    // «Título II do Livro II»: o nível de cima veio depois; completa o que acabou de entrar.
    if (ult && m.nivel < Math.min(...Object.keys(ult).map(Number)) && /^ ?d[ao] ?$/.test(t.slice(fimAnt, m.i))) { r.partes[r.partes.indexOf(ult)] = ult = { [m.nivel]: m.vals, ...ult }; cur = { ...ult }; fimAnt = m.f; continue; }
    fimAnt = m.f;
    const pai = { ...cur };
    for (const k of Object.keys(cur)) if (+k >= m.nivel) delete cur[k];
    const refina = ult && Object.keys(pai).length === Object.keys(cur).length; // desceu um nível: detalha o que acabou de entrar
    cur[m.nivel] = m.vals;
    if (refina) r.partes[r.partes.indexOf(ult)] = ult = { ...cur };
    else r.partes.push((ult = { ...cur }));
  }
  return res;
}

export const resumoPartes = (partes) => partes.map((p) => {
  const pl = (n, s, q) => `${n.length > 1 ? q : s} ${n.length > 2 && deRomano(n[n.length - 1].toLowerCase()) - deRomano(n[0].toLowerCase()) === n.length - 1 ? `${n[0]} a ${n[n.length - 1]}` : n.join(", ")}`;
  return [p[1] && p[1][0], p[2] && pl(p[2], "Tít.", "Títs."), p[3] && pl(p[3], "Cap.", "Caps."), p[4] && pl(p[4], "Seção", "Seções"), p[5] && pl(p[5], "Subseção", "Subseções")].filter(Boolean).join(", ");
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
      ja.artigos = [...ja.artigos, ...r.artigos]; ja.partes = [...ja.partes, ...r.partes]; ja.local = ja.local || r.local;
    }
  }
  const pronta = (r) => {
    const o = { nome: r.nome, titulo: tituloDaLei(r.nome) || r.nome, grupo: r.grupo, disciplinaId: r.disciplinaId, local: !!r.local };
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

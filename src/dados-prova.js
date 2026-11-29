// DADOS DA PROVA lidos do cabeçalho (29/11/2026, pendência da Onda 3).
//
// "Adicionar de uma prova anterior" pedia banca, ano, órgão, cargo e formato à mão, e eles quase
// sempre estão escritos no topo da prova colada ("VUNESP · TJSP · 2024 · Escrevente Técnico
// Judiciário"). Puro: lê o começo do texto e devolve o que reconheceu; quem chama preenche só
// os campos vazios e mostra o que detectou para o usuário conferir.

const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");

// Bancas: nome canônico (o da lista do app) e as grafias que aparecem nas provas.
const ALIAS_BANCAS = [
  [/\b(cebraspe|cespe)\b/i, "Cebraspe (CESPE)"],
  [/\bvunesp\b/i, "VUNESP"],
  [/\bfgv\b|fundacao getulio vargas/i, "FGV"],
  [/\bfcc\b|fundacao carlos chagas/i, "FCC"],
  [/\bibfc\b/i, "IBFC"],
  [/\bfundatec\b/i, "FUNDATEC"],
  [/\bcesgranrio\b/i, "CESGRANRIO"],
  [/\bquadrix\b/i, "QUADRIX"],
  [/\bconsulplan\b/i, "CONSULPLAN"],
  [/\binstituto aocp\b|\baocp\b/i, "AOCP"],
  [/\bfumarc\b/i, "FUMARC"],
  [/\bfaurgs\b/i, "FAURGS"],
];
const RE_ORGAO = /\b(TJ[-\s]?DFT|TJ[-\s]?[A-Z]{2}|TRF[-\s]?\d|TRT[-\s]?\d{1,2}|TRE[-\s]?[A-Z]{2}|MP[-\s]?[A-Z]{2}|MPF|MPU|MPT|DPE[-\s]?[A-Z]{2}|DPU|PGE[-\s]?[A-Z]{2}|PGM|AGU|PC[-\s]?[A-Z]{2}|PM[-\s]?[A-Z]{2}|STF|STJ|TST|TSE|STM|INSS|TCU|TCE[-\s]?[A-Z]{2}|CNJ)\b/;
const RE_CARGO_EXPLICITO = /\b(?:cargo|para o cargo de|emprego)\s*[:\-–]?\s*([^\n|;]{3,70})/i;
const CARGOS = /\b(juiz(?:a)? (?:de direito )?substitut[oa]|juiz(?:a)? federal substitut[oa]|promotor(?:a)? de justi[cç]a|procurador(?:a)?(?: do estado| da rep[uú]blica| municipal)?|defensor(?:a)? p[uú]blic[oa]|delegad[oa] de pol[ií]cia|escrevente t[eé]cnico judici[aá]rio|analista judici[aá]rio|t[eé]cnico judici[aá]rio|oficial de justi[cç]a|auditor(?:a)? fiscal|analista|t[eé]cnico)\b/i;

export function detectarDadosProva(texto) {
  const topo = String(texto || "").slice(0, 1500);
  if (topo.trim().length < 20) return {};
  const out = {};
  const s = sem(topo);
  for (const [re, nome] of ALIAS_BANCAS) if (re.test(s)) { out.banca = nome; break; }
  const ano = topo.match(/\b(19[89]\d|20[0-4]\d)\b/);
  if (ano) out.ano = ano[1];
  const org = topo.match(RE_ORGAO);
  if (org) out.orgao = org[1].replace(/[-\s]+/, "").toUpperCase();
  const ce = topo.match(RE_CARGO_EXPLICITO);
  const cg = ce ? ce[1].trim().replace(/\s{2,}/g, " ") : (topo.match(CARGOS) || [])[0];
  if (cg) out.cargo = cg.replace(/[.:\s]+$/, "").slice(0, 70);
  // Formato: Cebraspe é certo/errado por regra; senão, "julgue os itens" ou "( ) Certo".
  const corpo = String(texto || "");
  const alternativas = (corpo.match(/^\s*\(?[a-eA-E][).]\s+\S/gm) || []).length;
  const ceMarcas = (corpo.match(/\bjulgue\b|\(\s*\)\s*certo|\bcerto\s*\/\s*errado\b/gi) || []).length;
  if (out.banca === "Cebraspe (CESPE)" || (ceMarcas > 0 && alternativas < 3)) out.formato = "ce";
  else if (alternativas >= 3) out.formato = "mc";
  return out;
}

// Linha curta do que foi detectado, para o usuário conferir.
export function resumoDadosProva(d) {
  return [d.banca, d.ano, d.orgao, d.cargo, d.formato === "ce" ? "certo/errado" : d.formato === "mc" ? "múltipla escolha" : null].filter(Boolean).join(" · ");
}

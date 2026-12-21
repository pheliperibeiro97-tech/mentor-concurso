// COMPARAÇÃO AULA × MATERIAL (Onda 8, 29/11/2026).
//
// O que o professor disse (transcrição, com tempo) contra o que o material diz (páginas da
// apostila ligadas ao tópico da aula). A IA classifica em quatro grupos; o app NUNCA mostra
// referência que não conferiu: todo tempo citado tem de cair num trecho real da transcrição, e
// todo rótulo de material (M1, M2…) tem de ser uma das páginas enviadas. Item sem referência
// válida do lado que ele afirma sai da lista.
//
// Separação de origem (plano, Onda 8): "professor disse" (tempo da aula), "material diz"
// (material e página), "você anotou" (notas da aula, não passam pela IA) e "IA inferiu" (a
// `observacao` de uma divergência é sempre mostrada como inferência).
//
// Módulo puro: testado em dev/teste-comparacao.mjs.

import { lerTempo, fmtTempo } from "./transcricao.js";

export const GRUPOS = ["emComum", "soNaAula", "soNoMaterial", "divergencias"];
// Onda 4 (B11, princípio 2): eram 8 páginas de 2.500 caracteres e itens de 400; a comparação perdia o material.
export const MAX_PAGINAS = 16;
export const MAX_CHARS_PAGINA = 6000;
export const MAX_CHARS_AULA = 200000;

// Texto da aula para a IA: um trecho por linha, com o tempo entre colchetes.
export function aulaParaPrompt(trechos, max = MAX_CHARS_AULA) {
  let out = "";
  for (const t of trechos || []) {
    const linha = `[${fmtTempo(t.t)}] ${String(t.texto || "").trim()}\n`;
    if (out.length + linha.length > max) break;
    out += linha;
  }
  return out.trim();
}

// Escolhe as páginas do material mais parecidas com a aula. `resultados`: listas de busca por
// trecho da aula ([{ fonteId, pagina, score }]); soma o placar por página e fica com as melhores.
export function escolherPaginas(resultadosPorTrecho, max = MAX_PAGINAS) {
  const placar = new Map();
  for (const lista of resultadosPorTrecho || []) {
    (lista || []).forEach((r, i) => {
      if (!r || !r.fonteId) return;
      const k = `${r.fonteId}#${r.pagina == null ? "" : r.pagina}`;
      const atual = placar.get(k) || { fonteId: r.fonteId, pagina: r.pagina == null ? null : r.pagina, pontos: 0, vezes: 0 };
      atual.pontos += 1 / (i + 1); // posição na lista, não o score cru (escalas variam por busca)
      atual.vezes++;
      placar.set(k, atual);
    });
  }
  return [...placar.values()].sort((a, b) => b.pontos - a.pontos || b.vezes - a.vezes).slice(0, max);
}

// Rótulos M1..Mn para as páginas escolhidas (o que a IA cita).
export function rotularPaginas(paginas) {
  const rotulos = {};
  paginas.forEach((p, i) => { rotulos[`M${i + 1}`] = p; });
  return rotulos;
}

// Tempo citado pela IA → o início do trecho real mais próximo (até `tol` segundos), ou null.
export function casarTempo(v, temposValidos, tol = 60) {
  const t = lerTempo(String(v || "").replace(/[[\]]/g, ""));
  if (t === null || !temposValidos.length) return null;
  let melhor = null;
  for (const x of temposValidos) if (melhor === null || Math.abs(x - t) < Math.abs(melhor - t)) melhor = x;
  return Math.abs(melhor - t) <= tol ? melhor : null;
}

const lista = (v) => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);
const limpo = (s, max = 1200) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

// Resposta da IA → resultado CONFERIDO. `temposValidos`: inícios dos trechos da transcrição
// (segundos). `rotulos`: { M1: { fonteId, pagina, titulo } }.
// Cada item sai como { texto, aula: [segundos], material: [{ fonteId, pagina, titulo, rotulo }],
// professor?, materialDiz?, observacao? } e só fica se tiver as referências que o grupo exige.
export function validarComparacao(resp, { temposValidos = [], rotulos = {} } = {}) {
  const out = { emComum: [], soNaAula: [], soNoMaterial: [], divergencias: [], descartados: 0 };
  const r = resp && typeof resp === "object" ? resp : {};
  const refsAula = (it) => [...new Set(lista(it.aula ?? it.refsAula ?? it.tempos).map((x) => casarTempo(x, temposValidos)).filter((x) => x !== null))].sort((a, b) => a - b);
  const refsMat = (it) => {
    const vistos = new Set();
    return lista(it.material ?? it.refsMaterial ?? it.paginas)
      .map((x) => String(x || "").trim().toUpperCase().match(/^M\d+$/) ? String(x).trim().toUpperCase() : (String(x || "").match(/\bM\d+\b/i) || [""])[0].toUpperCase())
      .filter((x) => x && rotulos[x] && !vistos.has(x) && vistos.add(x))
      .map((x) => ({ ...rotulos[x], rotulo: x }));
  };
  for (const grupo of GRUPOS) {
    for (const it of lista(r[grupo])) {
      if (!it || typeof it !== "object") { out.descartados++; continue; }
      const texto = limpo(it.ponto ?? it.texto ?? it.resumo);
      const aula = refsAula(it);
      const material = refsMat(it);
      const precisaAula = grupo !== "soNoMaterial";
      const precisaMat = grupo !== "soNaAula";
      if (!texto || (precisaAula && !aula.length) || (precisaMat && !material.length)) { out.descartados++; continue; }
      const item = { texto, aula: precisaAula ? aula : [], material: precisaMat ? material : [] };
      if (grupo === "divergencias") {
        item.professor = limpo(it.professor ?? it.aulaDiz, 1200);
        item.materialDiz = limpo(it.materialDiz ?? it.noMaterial, 1200);
        const obs = limpo(it.observacao, 1200);
        if (obs) item.observacao = obs; // sempre exibida como inferência da IA
      }
      if (grupo === "soNaAula" && it.tipo) item.tipo = limpo(it.tipo, 40);
      out[grupo].push(item);
    }
  }
  return out;
}

export const totalItens = (c) => (c ? GRUPOS.reduce((a, g) => a + ((c[g] && c[g].length) || 0), 0) : 0);

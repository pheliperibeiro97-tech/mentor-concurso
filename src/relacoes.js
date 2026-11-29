// RELAÇÕES TIPADAS entre notas/resumos (Onda 6, 29/11/2026).
//
// A IA sugere como uma nota se liga a outras ("complementa", "é exceção a", "contradiz"…). A
// relação é um REGISTRO À PARTE: as notas não são alteradas (o original fica preservado). Cada
// sugestão nasce "sugerida" e só passa a valer com «Confirmar»; dá para trocar o tipo e desfazer.
//
// As candidatas são escolhidas AQUI, sem mandar a biblioteca para a IA: as notas do mesmo
// tópico e as mais parecidas por palavras. A IA só rotula as que fazem sentido. Módulo puro.

export const TIPOS_RELACAO = {
  complementa: "complementa",
  aprofunda: "aprofunda",
  exemplifica: "é exemplo de",
  excecao: "é exceção a",
  contradiz: "contradiz",
  prerequisito: "é pré-requisito de",
};

const PARADAS = new Set("a o os as de do da dos das e é em no na nos nas um uma por para com que se ao à aos às ou não mais como ser são foi pelo pela".split(" "));
const palavras = (t) => new Set(String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/<[^>]+>/g, " ").split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !PARADAS.has(w)));

// Escolhe até `max` candidatas para a nota `alvo` entre `notas` ({ id, titulo, texto, topicoId }).
export function candidatas(alvo, notas, max = 8) {
  const pa = palavras(alvo.titulo + " " + alvo.texto);
  if (!pa.size) return [];
  return (notas || [])
    .filter((n) => n.id !== alvo.id)
    .map((n) => {
      const pn = palavras(n.titulo + " " + n.texto);
      let comum = 0;
      for (const w of pa) if (pn.has(w)) comum++;
      const sim = comum / Math.sqrt(pa.size * Math.max(1, pn.size));
      return { ...n, sim: sim + (alvo.topicoId && n.topicoId === alvo.topicoId ? 0.15 : 0) };
    })
    .filter((n) => n.sim > 0.05)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, max);
}

// Normaliza a resposta da IA: só tipos conhecidos e só ids que estavam entre as candidatas.
export function validarSugestoes(resposta, idsCandidatas) {
  const ids = new Set(idsCandidatas);
  const lista = Array.isArray(resposta) ? resposta : Array.isArray(resposta && resposta.relacoes) ? resposta.relacoes : [];
  const vistos = new Set();
  const out = [];
  for (const r of lista) {
    if (!r || !ids.has(r.id) || !TIPOS_RELACAO[r.tipo] || vistos.has(r.id)) continue;
    vistos.add(r.id);
    out.push({ id: r.id, tipo: r.tipo, motivo: String(r.motivo || "").slice(0, 200) });
  }
  return out;
}

// Relações que envolvem uma nota (nos dois sentidos), sem as rejeitadas.
export function relacoesDe(relacoes, notaId) {
  return (relacoes || []).filter((r) => r.estado !== "rejeitada" && (r.de === notaId || r.para === notaId));
}

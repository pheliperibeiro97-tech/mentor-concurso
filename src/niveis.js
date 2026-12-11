export const NIVEIS_DIFICULDADE = [
  { v: "facil", rot: "Fácil" },
  { v: "medio", rot: "Médio" },
  { v: "dificil", rot: "Difícil" },
  { v: "muito_dificil", rot: "Muito difícil" },
];

const CHAVES_NIVEL = new Set(NIVEIS_DIFICULDADE.map(({ v }) => v));
const ROTULOS_NIVEL = Object.fromEntries(NIVEIS_DIFICULDADE.map(({ v, rot }) => [v, rot]));

export function normalizarDificuldade(v) {
  const chave = String(v || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, "_");
  if (chave === "avancada") return "muito_dificil";
  if (chave === "media") return "medio";
  return CHAVES_NIVEL.has(chave) ? chave : "medio";
}

export function rotuloDificuldade(v) {
  return ROTULOS_NIVEL[normalizarDificuldade(v)];
}

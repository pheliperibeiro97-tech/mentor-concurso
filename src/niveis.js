export const NIVEIS_DIFICULDADE = [
  { v: "facil", rot: "Fácil" },
  { v: "medio", rot: "Médio" },
  { v: "dificil", rot: "Difícil" },
  { v: "muito_dificil", rot: "Muito difícil" },
];

const CHAVES_NIVEL = new Set(NIVEIS_DIFICULDADE.map(({ v }) => v));
export function normalizarDificuldade(v) {
  const chave = String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s-]+/g, "_");
  if (chave === "avancada") return "muito_dificil";
  return CHAVES_NIVEL.has(chave) ? chave : "medio";
}

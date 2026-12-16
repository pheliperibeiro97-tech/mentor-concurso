// Frente 63 (C1–C4): explicações sob demanda da IA (flashcard, questão, Certo/Errado, erro) em duas camadas.
// O que o trecho do material sustenta fica em `resumido`/`detalhado`; o que a IA acrescenta de conhecimento
// geral fica em `complemento`, desenhado com o rótulo «Complemento da IA · confira».
// Formato gravado (D-63a): { resumido, detalhado, complemento, base: "material" | "geral", v: 2, h }.
// `h` (hash de base + resumido + detalhado + complemento) protege contra objeto MISTO vindo da mescla de um
// aparelho antigo, que grava só {resumido, detalhado}: com `h` que não confere, a tela desenha como legado.
// Módulo puro (sem imports): roda no Node para os testes.

export const VERSAO_EXPLICACAO = 2;

// FNV-1a de 32 bits em hexadecimal: só detecta alteração, não é segurança.
export function hashExplicacao({ base = "", resumido = "", detalhado = "", complemento = "" } = {}) {
  const s = [base, resumido, detalhado, complemento].map((x) => String(x || "")).join("␞");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// Monta o objeto gravado a partir da resposta da IA. `temTrecho`: o pedido levou o trecho do material.
export function novaExplicacao(r, { temTrecho = false } = {}) {
  const o = {
    resumido: String((r && r.resumido) || "").trim(),
    detalhado: String((r && r.detalhado) || "").trim(),
    complemento: temTrecho ? String((r && r.complemento) || "").trim() : "",
    base: temTrecho ? "material" : "geral",
    v: VERSAO_EXPLICACAO,
  };
  o.h = hashExplicacao(o);
  return o;
}

// v2 íntegro? (string, objeto antigo e objeto misto/alterado → false: desenho de legado)
export function explicacaoV2(c) {
  return !!(c && typeof c === "object" && c.v === VERSAO_EXPLICACAO && (c.base === "material" || c.base === "geral") && c.h === hashExplicacao(c));
}

// Texto corrido (verso de flashcard feito a partir de erro): a camada da IA continua identificada.
export function textoDaExplicacao(c) {
  if (!c) return "";
  if (typeof c === "string") return c;
  const base = c.detalhado || c.resumido || "";
  if (explicacaoV2(c) && c.complemento) return `${base}${base ? "\n\n" : ""}Complemento da IA (confira): ${c.complemento}`;
  return base;
}

// Regra de camadas do pedido (só quando há trecho do material). Proíbe afirmar frequência de banca em
// qualquer camada, salvo se o trecho trouxer o dado (pedido da auditora, Portões 1 e 2 da frente 63).
export function regraCamadasExplicacao({ duvida = false } = {}) {
  return (
    " DUAS CAMADAS: o TRECHO DO MATERIAL abaixo é a fonte do aluno. Em \"resumido\" e \"detalhado\" escreva só o que " +
    "o gabarito e esse trecho sustentam. Tudo o que você acrescentar de conhecimento geral (porquê além do trecho, " +
    "exemplo, contexto, doutrina) vai em \"complemento\", que pode ficar vazio. Não afirme que o material não trata " +
    "de algo. Não afirme frequência de cobrança em provas (por exemplo, «as bancas costumam…», «cai muito») em " +
    "nenhuma camada, salvo se o próprio trecho trouxer esse dado." +
    (duvida
      ? " A DÚVIDA do aluno é respondida em primeiro lugar: no início do \"detalhado\" se o trecho ou o gabarito " +
        "a respondem; senão, no início do \"complemento\", focada na dúvida (e o \"detalhado\" fica só com o que o " +
        "trecho sustenta). O \"resumido\" nunca responde à dúvida com conhecimento geral."
      : "")
  );
}

export const FORMATO_JSON_CAMADAS = '{"resumido":"...","detalhado":"...","complemento":"..."}';

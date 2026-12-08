// «Refinar com IA» nas sugestões de avulsas (v0.30a). A IA é só uma segunda opinião sobre a
// PROPOSTA: comenta, aponta sugestões que podem sair e propõe tarefas novas ligadas a tópicos que
// o app escolheu (os candidatos). Este módulo confere a resposta mecanicamente, sem confiar nela:
// - «tirar» só vale para um número que existe na lista;
// - «acrescentar» só vale para um candidato que ainda não está na lista;
// - candidato com tarefa FIXA (na reta final, tópico abaixo de 50 ou sem classificação: só a
//   prática direcionada) entra com o título e a categoria do app, nunca com o texto da IA;
// - o resto é descartado e contado, para a tela dizer quantas sugestões ficaram fora.
// Nada aqui grava: quem aplica é a revisão em lote, e o usuário decide item a item.

export const CATEGORIAS_TAREFA = ["Materiais", "Lei Seca", "Jurisprudência", "Prática", "Revisão", "Não definida"];
export const MAX_AJUSTES = 5;
const MAX_TITULO = 140;
const MAX_COMENTARIO = 600;

const limpar = (s, max) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max);

// resposta: { comentario, ajustes: [{ acao: "tirar"|"acrescentar", item, topicoId, titulo, categoria, motivo }] }
// itens: a lista proposta (o número que a IA vê é o índice + 1).
// candidatos: [{ id, nome, fixo: { titulo, categoria } | null }]
export function validarRefinoAvulsas(resposta, { itens = [], candidatos = [] } = {}) {
  const r = resposta && typeof resposta === "object" ? resposta : {};
  const ajustes = Array.isArray(r.ajustes) ? r.ajustes : [];
  const porId = new Map(candidatos.map((c) => [c.id, c]));
  const naLista = new Set(itens.map((t) => t && t.topicoId).filter(Boolean));
  const tirar = [];
  const acrescentar = [];
  const tirados = new Set();
  let descartados = 0;
  for (const a of ajustes) {
    if (tirar.length + acrescentar.length >= MAX_AJUSTES) { descartados++; continue; }
    const acao = String((a && a.acao) || "").toLowerCase();
    const motivo = limpar(a && a.motivo, 200);
    if (acao === "tirar" || acao === "remover") {
      const n = Number(a.item);
      const i = Number.isInteger(n) ? n - 1 : -1;
      if (i < 0 || i >= itens.length || tirados.has(i)) { descartados++; continue; }
      tirados.add(i);
      tirar.push({ i, motivo });
    } else if (acao === "acrescentar" || acao === "adicionar") {
      const c = porId.get(a && a.topicoId);
      if (!c || naLista.has(c.id)) { descartados++; continue; }
      let titulo, categoria;
      if (c.fixo) {
        titulo = c.fixo.titulo;
        categoria = c.fixo.categoria;
      } else {
        titulo = limpar(a.titulo, MAX_TITULO);
        categoria = CATEGORIAS_TAREFA.includes(a.categoria) ? a.categoria : "Não definida";
        if (titulo.length < 3) { descartados++; continue; }
      }
      naLista.add(c.id);
      acrescentar.push({ titulo, categoria, topicoId: c.id, motivo });
    } else {
      descartados++;
    }
  }
  return { comentario: limpar(r.comentario, MAX_COMENTARIO), tirar, acrescentar, descartados };
}

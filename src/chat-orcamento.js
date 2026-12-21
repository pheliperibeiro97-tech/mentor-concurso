// Orçamento do que o CHAT manda à IA numa pergunta (Frente 64, D-64c). Um orçamento ÚNICO, por trechos
// INTEIROS, para anexos, material e guia do app: o que vai à IA cabe sem o corte de segurança de 10.000 de
// ia-provider agir, e o rodapé lista exatamente o que foi. Antes, os anexos tinham 12.000 à parte e o
// material 8.000, e o corte decepava o fim (rodapé com trechos que a IA não recebeu).
// Módulo puro (sem DOM nem store), para os testes em Node.

// Onda 3c (README 5.5, princípio 2): eram 8.000 (umas três páginas) e 5.000 para os anexos. O modelo lê muito mais;
// o limite real do plano grátis é de ritmo, não de tamanho.
export const ORCAMENTO_TRECHOS_CHAT = 40000;
// Com resultado do material, os anexos ficam com no máximo isto; o resto é do material (e do guia).
export const TETO_ANEXOS_COM_MATERIAL = 24000;

// O que um trecho ocupa no pedido: «[N] (origem)\n» + trecho + «\n\n».
export const custoTrecho = (x) => String((x && x.trecho) || "").length + String((x && x.origem) || "").length + 10;

// Os trechos, na ordem dada (a da relevância), que cabem INTEIROS no orçamento. Onda 3c (B13): o trecho que não
// cabe é PULADO e os seguintes que cabem entram (antes parava nele, e um trecho grande no alto da lista deixava
// de fora todos os de baixo). A ordem continua a da relevância.
export function caberNoOrcamento(lista, orcamento) {
  const out = [];
  let usado = 0;
  for (const x of lista || []) {
    const c = custoTrecho(x);
    if (usado + c > orcamento) continue;
    out.push(x);
    usado += c;
  }
  return out;
}

// Material e guia de uma pergunta (store.recuperarTrechos): o guia vai na frente só em pergunta sobre o app
// (Frente 63, C8); senão, por último. Os dois dividem o orçamento (D-64c): o guia não vai mais «à parte».
export function trechosDoChat(conteudo, guia, guiaNaFrente) {
  return caberNoOrcamento(guiaNaFrente ? [...(guia || []), ...(conteudo || [])] : [...(conteudo || []), ...(guia || [])], ORCAMENTO_TRECHOS_CHAT);
}

// Teto dos anexos, decidido DEPOIS de consultar o material (pedido da auditora no Portão 2): se o material
// tem resultado (o guia não conta), 5.000; senão, o orçamento inteiro.
export const tetoDosAnexos = (material) => ((material || []).some((x) => x.tipo !== "guia") ? TETO_ANEXOS_COM_MATERIAL : ORCAMENTO_TRECHOS_CHAT);

// Anexos primeiro (dentro do teto), depois material e guia no que sobrar do orçamento único.
export function juntarAnexosEMaterial(anexos, material) {
  const a = caberNoOrcamento(anexos, tetoDosAnexos(material));
  const usado = a.reduce((n, x) => n + custoTrecho(x), 0);
  return [...a, ...caberNoOrcamento(material, ORCAMENTO_TRECHOS_CHAT - usado)];
}

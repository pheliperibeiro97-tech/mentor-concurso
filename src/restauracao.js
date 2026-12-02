// O QUE UMA RESTAURAÇÃO DE BACKUP APAGARIA (v0.24e). Puro: sem DOM nem store.
//
// Importar um backup SUBSTITUI o estado; com a sincronização ligada, os itens que existem hoje e
// não estão no backup são apagados também nos outros aparelhos na sincronização seguinte (a
// mesclagem vê a ausência como exclusão feita aqui). Antes, a única pergunta era genérica
// («substitui todos os dados»). Esta função lista o que sumiria, por coleção, para a tela mostrar
// e deixar cancelar. Restauração sem perda (o backup contém tudo o que existe hoje) devolve vazio.

// Coleções com nome legível. As outras aparecem pelo nome técnico (ainda assim contadas).
const NOMES = {
  indicacoes: ["item de Lei Seca/Jurisprudência", "itens de Lei Seca/Jurisprudência"],
  flashcards: ["flashcard", "flashcards"],
  questoes: ["questão", "questões"],
  resumos: ["página do Caderno", "páginas do Caderno"],
  cadernos: ["caderno", "cadernos"],
  documentos: ["material", "materiais"],
  missoes: ["tarefa", "tarefas"],
  sessoes: ["sessão de estudo", "sessões de estudo"],
  tentativas: ["resposta registrada", "respostas registradas"],
  errosManuais: ["erro anotado", "erros anotados"],
  mapasMentais: ["mapa mental", "mapas mentais"],
  topicos: ["tópico do edital", "tópicos do edital"],
  disciplinas: ["disciplina", "disciplinas"],
  gravacoes: ["aula gravada", "aulas gravadas"],
  redacoes: ["redação", "redações"],
  marcacoes: ["marcação", "marcações"],
  lembretes: ["lembrete", "lembretes"],
};
const ehColecao = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === "object" && typeof x.id === "string");
const tituloDe = (x) => String(x.referencia || x.titulo || x.nome || x.frente || x.enunciado || x.texto || x.id).replace(/\s+/g, " ").trim().slice(0, 70);

// Junta (coleção → Map id → item) do topo e de cada concurso (perfis[]). O mesmo id visto duas
// vezes (o topo pode espelhar o concurso ativo) conta uma vez só.
function indexar(estado) {
  const m = new Map();
  const add = (o) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (k === "perfis" || k === "_sync" || !ehColecao(v)) continue;
      if (!m.has(k)) m.set(k, new Map());
      for (const x of v) m.get(k).set(x.id, x);
    }
  };
  add(estado);
  for (const p of (estado && Array.isArray(estado.perfis) ? estado.perfis : [])) add(p);
  return m;
}

// → [{ colecao, nome, quantidade, exemplos: [títulos] }], da coleção com mais itens para a com menos.
export function itensQueARestauracaoApaga(atual, backup) {
  const a = indexar(atual), b = indexar(backup);
  const out = [];
  for (const [col, itens] of a) {
    const noBackup = b.get(col) || new Map();
    const fora = [...itens.values()].filter((x) => !noBackup.has(x.id));
    if (!fora.length) continue;
    const [sing, plur] = NOMES[col] || [col, col];
    out.push({ colecao: col, nome: fora.length === 1 ? sing : plur, quantidade: fora.length, exemplos: fora.slice(0, 4).map(tituloDe) });
  }
  return out.sort((x, y) => y.quantidade - x.quantidade);
}

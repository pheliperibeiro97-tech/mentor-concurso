// O QUE UMA RESTAURAÇÃO DE BACKUP SUBSTITUI (v0.24e/f). Puro: sem DOM nem store.
//
// Importar um backup SUBSTITUI o estado inteiro; com a sincronização ligada, o que existe hoje e
// não está no backup é apagado também nos outros aparelhos. A análise cobre TUDO o que a
// importação troca, em quatro grupos:
//   - removidos: itens com `id` que existem hoje e não estão no backup (em qualquer concurso de
//     `perfis[]`, e o próprio concurso quando ele inteiro falta);
//   - revertidos: itens com `id` que existem nos dois, mas o backup tem outra versão (o que foi
//     editado depois volta atrás, inclusive dentro do item, como as origens de uma citada);
//   - semId: listas cujos itens não têm `id` (ex.: listas de textos), por campo: entradas de hoje
//     que não estão no backup;
//   - campos: objetos e valores soltos (configurações, dados do concurso…) que mudam.
// Perda (o que dispara o aviso destrutivo) = removidos + revertidos + semId. Os campos aparecem no
// aviso, mas sozinhos não o disparam (quase todo backup difere em configuração e carimbos).
// Fica de fora só o que não é dado do usuário: `_sync` e `modificadoEm`.

const NOMES = {
  perfis: ["concurso inteiro", "concursos inteiros"],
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
  memoria: ["fato da memória do Mentor", "fatos da memória do Mentor"],
};
const NOMES_CAMPOS = { config: "configurações (inclusive a conexão de sincronização deste aparelho)", concurso: "dados do concurso", meta: "informações internas do app" };
const FORA = new Set(["_sync", "modificadoEm"]);
const ehObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const ehColecao = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => ehObj(x) && typeof x.id === "string");
const tituloDe = (x) => String(x.referencia || x.titulo || x.nome || x.frente || x.enunciado || x.texto || x.id).replace(/\s+/g, " ").trim().slice(0, 70);
function canon(v) {
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (ehObj(v)) return "{" + Object.keys(v).filter((k) => v[k] !== undefined && !FORA.has(k)).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}

// Percorre o topo e cada concurso. O topo pode espelhar o concurso ativo (acessores): o mesmo id
// visto duas vezes conta uma vez só.
function coletar(estado) {
  const col = new Map();   // nome → Map(id → item)
  const semId = new Map(); // caminho → [canon de cada entrada]
  const campos = new Map(); // caminho → canon
  const perfis0 = estado && Array.isArray(estado.perfis) ? estado.perfis : [];
  const doConcurso = new Set(perfis0.flatMap((p) => (ehObj(p) ? Object.keys(p) : [])));
  const visitar = (o, prefixo) => {
    if (!ehObj(o)) return;
    for (const [k, v] of Object.entries(o)) {
      if (FORA.has(k) || k === "perfis") continue;
      if (prefixo === "" && doConcurso.has(k) && !ehColecao(v)) continue; // espelho do concurso ativo
      if (ehColecao(v)) {
        if (!col.has(k)) col.set(k, new Map());
        for (const x of v) col.get(k).set(x.id, x);
      } else if (Array.isArray(v)) {
        if (v.length) semId.set(prefixo + k, v.map(canon));
      } else if (v !== null && v !== undefined) {
        campos.set(prefixo + k, canon(v));
      }
    }
  };
  visitar(estado, "");
  const perfis = estado && Array.isArray(estado.perfis) ? estado.perfis : [];
  if (perfis.length) {
    col.set("perfis", new Map(perfis.filter((p) => p && p.id).map((p) => [p.id, { id: p.id, nome: p.nome || p.id }])));
    for (const p of perfis) visitar(p, `concurso «${p.nome || p.id}» › `);
  }
  return { col, semId, campos };
}

export function analisarRestauracao(atual, backup) {
  const a = coletar(atual), b = coletar(backup);
  const removidos = [], revertidos = [], semId = [], campos = [];
  for (const [nome, itens] of a.col) {
    const noBackup = b.col.get(nome) || new Map();
    const fora = [], mudam = [];
    for (const x of itens.values()) {
      const y = noBackup.get(x.id);
      if (!y) fora.push(x);
      else if (nome !== "perfis" && canon(x) !== canon(y)) mudam.push(x);
    }
    const [sing, plur] = NOMES[nome] || [nome, nome];
    if (fora.length) removidos.push({ colecao: nome, nome: fora.length === 1 ? sing : plur, quantidade: fora.length, ids: fora.map((x) => x.id), exemplos: fora.slice(0, 4).map(tituloDe) });
    if (mudam.length) revertidos.push({ colecao: nome, nome: mudam.length === 1 ? sing : plur, quantidade: mudam.length, ids: mudam.map((x) => x.id), exemplos: mudam.slice(0, 4).map(tituloDe) });
  }
  for (const [caminho, entradas] of a.semId) {
    const resto = [...(b.semId.get(caminho) || [])];
    let perdidas = 0;
    for (const e of entradas) { const i = resto.indexOf(e); if (i >= 0) resto.splice(i, 1); else perdidas++; }
    if (perdidas) semId.push({ caminho, quantidade: perdidas });
  }
  for (const [caminho, v] of a.campos) if (b.campos.get(caminho) !== v) campos.push(caminho);
  const ord = (l) => l.sort((x, y) => y.quantidade - x.quantidade);
  return {
    removidos: ord(removidos), revertidos: ord(revertidos), semId: ord(semId),
    campos: campos.map((c) => NOMES_CAMPOS[c] || c),
    perda: removidos.length + revertidos.length + semId.length > 0,
  };
}

// Comparação determinística (chaves ordenadas): a cópia gravada tem de ser IGUAL ao que se pediu
// para gravar, não só ter o mesmo número de itens.
export function canonico(v) { return canon(v); }

// v0.24h: materiais cujo TEXTO uma substituição pelo estado `alvo` destruiria. O texto de um
// material só é regravado quando o alvo traz páginas para ele (importarBackup grava as páginas do
// alvo por cima); sem páginas no alvo, o texto atual continua no aparelho. Em risco, então: o que o
// alvo não tem (removido) e o que o alvo traz com páginas/figuras diferentes (revertido).
// Só conta material com texto neste aparelho (sem texto, não há o que perder).
export const docsDe = (o) => [o, ...((o && Array.isArray(o.perfis)) ? o.perfis : [])].flatMap((x) => (x && Array.isArray(x.documentos) ? x.documentos : []));
export function docsEmRisco(atual, alvo) {
  const noAlvo = new Map(docsDe(alvo).map((d) => [d.id, d]));
  const vistos = new Set(), ids = [];
  for (const d of docsDe(atual)) {
    if (!d || vistos.has(d.id) || !Array.isArray(d.paginas) || !d.paginas.length) continue;
    vistos.add(d.id);
    const a = noAlvo.get(d.id);
    if (!a) { ids.push(d.id); continue; }
    if (Array.isArray(a.paginas) && (canon(a.paginas) !== canon(d.paginas) || canon(a.figuras || []) !== canon(d.figuras || []))) ids.push(d.id);
  }
  return ids;
}
// Compatível com a v0.24e: só os removidos.
export function itensQueARestauracaoApaga(atual, backup) {
  return analisarRestauracao(atual, backup).removidos;
}

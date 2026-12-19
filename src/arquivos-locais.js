// PDFs dos materiais NESTE computador (só desktop).
//
// O caminho do arquivo original (`caminhoOriginal`, que viaja na sincronização) é o de quem vinculou:
// `E:\felip\...` numa máquina, `C:\Users\User\OneDrive...` noutra. Gravar outro caminho por cima
// quebrava o aparelho anterior. Agora o caminho sincronizado é só uma REFERÊNCIA, e cada aparelho
// guarda, FORA do estado e sem sincronizar, onde encontra o arquivo:
//   1. o que já achou antes (por material);
//   2. a própria referência, se existir neste computador;
//   3. as «pastas de materiais» deste aparelho: a referência é refeita a partir de cada pasta,
//      do fim para o começo (`pasta\Direito Penal\Aula 01.pdf`, `pasta\Aula 01.pdf`…);
//   4. «Reencontrar»: varre as pastas e casa pelo nome do arquivo.
// Nada disso toca o estado do app nem o cofre: grifos e notas seguem presos ao material e à página.

const CHAVE_RAIZES = "mentor_raizes_materiais_v1";
const CHAVE_ACHADOS = "mentor_pdfs_locais_v1";

// Leitura do disco: no app de computador são comandos do Tauri; os testes trocam por um disco falso.
let backend = null;
export function definirBackend(b) { backend = b; }
async function disco() {
  if (backend) return backend;
  const { invoke } = await import("@tauri-apps/api/core");
  backend = {
    existem: (caminhos) => invoke("existem_pdfs", { caminhos }),
    listar: (pasta) => invoke("listar_pdfs", { pasta }),
  };
  return backend;
}

function ler(chave, padrao) {
  try { const v = JSON.parse(localStorage.getItem(chave)); return v == null ? padrao : v; } catch (_) { return padrao; }
}
function gravar(chave, v) {
  try { localStorage.setItem(chave, JSON.stringify(v)); } catch (_) { /* sem armazenamento: vale só nesta sessão */ }
}

// ---- pastas de materiais deste aparelho
export function raizes() {
  const r = ler(CHAVE_RAIZES, []);
  return Array.isArray(r) ? r.filter((x) => typeof x === "string" && x) : [];
}
export function adicionarRaiz(pasta) {
  const p = String(pasta || "").replace(/[\\/]+$/, "");
  if (!p) return raizes();
  const lista = raizes();
  if (!lista.some((x) => x.toLowerCase() === p.toLowerCase())) lista.push(p);
  gravar(CHAVE_RAIZES, lista);
  return lista;
}
export function removerRaiz(pasta) {
  const lista = raizes().filter((x) => x !== pasta);
  gravar(CHAVE_RAIZES, lista);
  return lista;
}

// ---- o que este aparelho já achou, por material
function achados() { const a = ler(CHAVE_ACHADOS, {}); return a && typeof a === "object" && !Array.isArray(a) ? a : {}; }
export function achadoLocal(docId) { return achados()[docId] || null; }
export function gravarAchado(docId, caminho) {
  const a = achados();
  if (caminho) a[docId] = caminho; else delete a[docId];
  gravar(CHAVE_ACHADOS, a);
}

// ---- caminhos
const sepDe = (c) => (String(c).includes("\\") ? "\\" : "/");
export const partes = (c) => String(c || "").split(/[\\/]+/).filter(Boolean).filter((s, i) => !(i === 0 && /^[A-Za-z]:$/.test(s)));
export const nomeDoArquivo = (c) => { const p = partes(c); return p.length ? p[p.length - 1] : ""; };
const chaveNome = (n) => String(n || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

// Caminhos que o arquivo teria sob uma pasta deste aparelho, do mais completo ao só o nome.
export function candidatosPorRaiz(referencia, raiz) {
  const seg = partes(referencia);
  const sep = sepDe(raiz);
  const base = String(raiz).replace(/[\\/]+$/, "");
  const lista = [];
  for (let k = seg.length; k >= 1; k--) lista.push(base + sep + seg.slice(-k).join(sep));
  return lista;
}

// Onde está o PDF deste material neste aparelho? { caminho, via } ou null.
// `via`: "local" (achado antes), "referencia" (o caminho sincronizado existe aqui), "pasta" (refeito por uma pasta).
export async function resolver(doc) {
  if (!doc) return null;
  const d = await disco();
  const ref = doc.caminhoOriginal || null;
  const antes = achadoLocal(doc.id);
  const lista = [];
  if (antes) lista.push([antes, "local"]);
  if (ref) lista.push([ref, "referencia"]);
  if (ref) for (const r of raizes()) for (const c of candidatosPorRaiz(ref, r)) lista.push([c, "pasta"]);
  const unicos = []; const vistos = new Set();
  for (const [c, via] of lista) if (!vistos.has(c)) { vistos.add(c); unicos.push([c, via]); }
  if (!unicos.length) return null;
  const existe = await d.existem(unicos.map((x) => x[0]));
  const i = existe.findIndex(Boolean);
  if (i < 0) { if (antes) gravarAchado(doc.id, null); return null; }
  const [caminho, via] = unicos[i];
  // Guarda o que veio das pastas; um achado antigo que não vale mais (arquivo movido) é esquecido.
  if (antes && antes !== caminho) gravarAchado(doc.id, via === "pasta" ? caminho : null);
  else if (!antes && via === "pasta") gravarAchado(doc.id, caminho);
  return { caminho, via };
}

// Quantos materiais com PDF vinculado têm o arquivo neste aparelho? Confere todos de uma vez.
export async function situacao(docs) {
  const d = await disco();
  const com = (docs || []).filter((x) => x && x.caminhoOriginal && /\.pdf$/i.test(x.caminhoOriginal));
  const rs = raizes();
  const planos = com.map((doc) => {
    const l = [];
    const antes = achadoLocal(doc.id);
    if (antes) l.push(antes);
    l.push(doc.caminhoOriginal);
    for (const r of rs) l.push(...candidatosPorRaiz(doc.caminhoOriginal, r));
    return [...new Set(l)];
  });
  const todos = planos.flat();
  const existe = todos.length ? await d.existem(todos) : [];
  let p = 0; const faltam = []; let achadosN = 0;
  com.forEach((doc, i) => {
    const n = planos[i].length;
    const ix = existe.slice(p, p + n).findIndex(Boolean);
    if (ix >= 0) { achadosN++; const c = planos[i][ix]; if (c !== doc.caminhoOriginal && c !== achadoLocal(doc.id)) gravarAchado(doc.id, c); }
    else faltam.push({ id: doc.id, titulo: doc.titulo || nomeDoArquivo(doc.caminhoOriginal), arquivo: nomeDoArquivo(doc.caminhoOriginal) });
    p += n;
  });
  return { total: com.length, achados: achadosN, faltam };
}

// Varre as pastas deste aparelho e casa os materiais que ainda não têm arquivo, pelo nome.
// Vários arquivos com o mesmo nome: vale o que tem mais pastas finais iguais à referência; empate = ambíguo
// (não escolhe sozinho: o material fica na lista de pendentes).
export async function reencontrar(docs, { aoProgresso } = {}) {
  const d = await disco();
  const rs = raizes();
  if (!rs.length) return { achados: 0, ambiguos: [], faltam: [], semPasta: true, varridos: 0 };
  const indice = new Map(); let varridos = 0;
  for (let i = 0; i < rs.length; i++) {
    let lista = [];
    try { lista = await d.listar(rs[i]); } catch (_) { lista = []; }
    varridos += lista.length;
    for (const it of lista) { const k = chaveNome(nomeDoArquivo(it.caminho)); if (!indice.has(k)) indice.set(k, []); indice.get(k).push(it.caminho); }
    if (aoProgresso) aoProgresso((i + 1) / rs.length);
  }
  const antes = await situacao(docs);
  const pend = new Set(antes.faltam.map((x) => x.id));
  let achadosN = 0; const ambiguos = []; const faltam = [];
  for (const doc of docs || []) {
    if (!pend.has(doc.id)) continue;
    const cands = indice.get(chaveNome(nomeDoArquivo(doc.caminhoOriginal))) || [];
    if (!cands.length) { faltam.push({ id: doc.id, titulo: doc.titulo, arquivo: nomeDoArquivo(doc.caminhoOriginal) }); continue; }
    const ref = partes(doc.caminhoOriginal).reverse();
    const pontos = cands.map((c) => { const s = partes(c).reverse(); let n = 0; while (n < s.length && n < ref.length && chaveNome(s[n]) === chaveNome(ref[n])) n++; return n; });
    const melhor = Math.max(...pontos);
    const topo = cands.filter((_, i) => pontos[i] === melhor);
    if (topo.length === 1) { gravarAchado(doc.id, topo[0]); achadosN++; }
    else ambiguos.push({ id: doc.id, titulo: doc.titulo, arquivo: nomeDoArquivo(doc.caminhoOriginal), opcoes: topo });
  }
  return { achados: achadosN, ambiguos, faltam, semPasta: false, varridos };
}

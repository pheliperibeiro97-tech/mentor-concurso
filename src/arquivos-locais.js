// PDFs dos materiais NESTE computador (só aplicativo de computador).
//
// O caminho do arquivo original (`caminhoOriginal`, que viaja na sincronização) é o de quem vinculou:
// `E:\felip\...` numa máquina, `C:\Users\User\OneDrive...` noutra. Gravar outro caminho por cima
// quebrava o aparelho anterior. Agora o caminho sincronizado é só uma REFERÊNCIA, e cada aparelho
// guarda, FORA do estado e sem sincronizar, onde encontra o arquivo:
//   1. o que já achou antes (por material);
//   2. a própria referência, se existir neste computador;
//   3. as «pastas de materiais» deste aparelho: a referência é refeita a partir de cada pasta,
//      do fim para o começo (`pasta\Direito Penal\Aula 01.pdf`; só o nome do arquivo, `pasta\Aula 01.pdf`,
//      apenas quando nenhum outro material tem esse mesmo nome de arquivo);
//   4. «Reencontrar»: varre as pastas e casa pelo nome do arquivo.
// Casar só pelo nome é arriscado (`Penal\Aula 01.pdf` × `Civil\Aula 01.pdf`): por isso o nome sozinho só vale
// quando é único entre os materiais e entre os arquivos achados, um arquivo nunca vai para dois materiais, e o
// leitor confere o número de páginas antes de aceitar um arquivo achado automaticamente.
// Nada disso toca o estado do app nem o cofre: grifos e notas seguem presos ao material e à página.

const CHAVE_RAIZES = "mentor_raizes_materiais_v1";
const CHAVE_ACHADOS = "mentor_pdfs_locais_v1";
const LOTE = 300; // caminhos conferidos por chamada ao disco (OneDrive/rede lentos não prendem tudo de uma vez)
const VALIDADE_SITUACAO_MS = 20000;

// Leitura do disco: no app de computador são comandos do Tauri; os testes trocam por um disco falso.
//   existem(caminhos) -> boolean[] (arquivo comum que existe)   ·   listar(pasta) -> { itens: [{caminho, tamanho}], truncado }
let backend = null;
export function definirBackend(b) { backend = b; cacheSituacao = null; }
async function disco() {
  if (backend) return backend;
  const { invoke } = await import("@tauri-apps/api/core");
  backend = {
    existem: (caminhos) => invoke("existem_arquivos", { caminhos }),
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
// Tira a barra do fim, menos na raiz de um disco: `E:\` é o disco, `E:` seria «a pasta atual do E:».
function limparRaiz(pasta) {
  const p = String(pasta || "").trim().replace(/[\\/]+$/, "");
  if (/^[A-Za-z]:$/.test(p)) return p + "\\";
  return p;
}
export function adicionarRaiz(pasta) {
  const p = limparRaiz(pasta);
  if (!p) return raizes();
  const lista = raizes();
  if (!lista.some((x) => x.toLowerCase() === p.toLowerCase())) lista.push(p);
  gravar(CHAVE_RAIZES, lista);
  cacheSituacao = null;
  return lista;
}
export function removerRaiz(pasta) {
  const lista = raizes().filter((x) => x !== pasta);
  gravar(CHAVE_RAIZES, lista);
  cacheSituacao = null;
  return lista;
}

// ---- o que este aparelho já achou, por material: { c: caminho, o: "pasta" | "manual" }
// «manual» = o usuário escolheu o arquivo no menu do material. Esse NÃO é esquecido quando o arquivo some por
// um tempo (disco externo, OneDrive offline); o que veio das pastas é refeito se não existir mais.
function achados() { const a = ler(CHAVE_ACHADOS, {}); return a && typeof a === "object" && !Array.isArray(a) ? a : {}; }
function achadoCompleto(docId) {
  const v = achados()[docId];
  if (!v) return null;
  return typeof v === "string" ? { c: v, o: "pasta" } : v && v.c ? v : null;
}
export function achadoLocal(docId) { const a = achadoCompleto(docId); return a ? a.c : null; }
export function achadoManual(docId) { const a = achadoCompleto(docId); return !!(a && a.o === "manual"); }
export function gravarAchado(docId, caminho, origem = "pasta") {
  const a = achados();
  if (caminho) a[docId] = { c: caminho, o: origem === "manual" ? "manual" : "pasta" }; else delete a[docId];
  gravar(CHAVE_ACHADOS, a);
  cacheSituacao = null;
}
// Material apagado ou «apagar tudo»: some também a marca deste aparelho.
export function esquecerMaterial(docId) { conferidos.delete(docId); gravarAchado(docId, null); }
export function esquecerTudo() { conferidos.clear(); gravar(CHAVE_ACHADOS, {}); cacheSituacao = null; }
// O leitor viu que o arquivo achado automaticamente não é deste material (nº de páginas diferente).
export function esquecerAchadoAutomatico(docId) { if (!achadoManual(docId)) gravarAchado(docId, null); }

// O usuário escolheu, entre as opções de um material ambíguo, o arquivo certo (vale como vínculo manual).
export function escolherOpcao(docId, caminho) { gravarAchado(docId, caminho, "manual"); conferidos.set(docId, true); }

// ---- caminhos
const sepDe = (c) => (String(c).includes("\\") ? "\\" : "/");
// Segmentos do caminho, sem a letra do disco nem os prefixos do Windows (`\\?\C:\...`, `\\?\UNC\servidor\...`).
export const partes = (c) => String(c || "").replace(/^[\\/]{2}\?[\\/](UNC[\\/])?/i, "").split(/[\\/]+/).filter(Boolean).filter((s, i) => !(i === 0 && /^[A-Za-z]:$/.test(s)));
export const nomeDoArquivo = (c) => { const p = partes(c); return p.length ? p[p.length - 1] : ""; };
const chaveNome = (n) => String(n || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const chaveCaminho = (c) => String(c || "").normalize("NFC").toLowerCase().replace(/[\\/]+/g, "/");

// Quantos materiais têm este mesmo nome de arquivo na referência? (para saber se o nome sozinho identifica)
function contagemDeNomes(docs) {
  const n = new Map();
  for (const d of docs || []) { if (!d || !d.caminhoOriginal) continue; const k = chaveNome(nomeDoArquivo(d.caminhoOriginal)); n.set(k, (n.get(k) || 0) + 1); }
  return n;
}
function nomeUnico(doc, nomes) {
  return !!nomes && (nomes.get(chaveNome(nomeDoArquivo(doc.caminhoOriginal))) || 0) === 1;
}

// Caminhos que o arquivo teria sob uma pasta deste aparelho, do mais completo ao mais curto.
// `comNome`: inclui o candidato «pasta\nome.pdf» (só quando o nome sozinho identifica o material).
export function candidatosPorRaiz(referencia, raiz, { comNome = true } = {}) {
  const seg = partes(referencia);
  const sep = sepDe(raiz);
  const base = String(raiz).replace(/[\\/]+$/, "");
  const lista = [];
  for (let k = seg.length; k >= (comNome ? 1 : 2); k--) lista.push(base + sep + seg.slice(-k).join(sep));
  // Nome com acento: o macOS grava decomposto (NFD) e o Windows compõe (NFC); o disco só aceita a forma certa.
  const outras = [];
  for (const c of lista) { const nfc = c.normalize("NFC"), nfd = c.normalize("NFD"); if (nfc !== nfd) outras.push(c === nfc ? nfd : nfc); }
  return [...lista, ...outras];
}

function planoDoMaterial(doc, nomes) {
  const l = [];
  const a = achadoCompleto(doc.id);
  if (a) l.push([a.c, "local"]);
  if (doc.caminhoOriginal) {
    l.push([doc.caminhoOriginal, "referencia"]);
    const comNome = nomeUnico(doc, nomes);
    for (const r of raizes()) for (const c of candidatosPorRaiz(doc.caminhoOriginal, r, { comNome })) l.push([c, "pasta"]);
  }
  const vistos = new Set();
  return l.filter(([c]) => (vistos.has(c) ? false : (vistos.add(c), true)));
}

async function existemEmLotes(d, caminhos) {
  const saida = [];
  for (let i = 0; i < caminhos.length; i += LOTE) saida.push(...(await d.existem(caminhos.slice(i, i + LOTE))));
  return saida;
}

// Onde está o arquivo deste material neste aparelho? { caminho, via } ou null.
// `via`: "local" (achado antes), "referencia" (o caminho sincronizado existe aqui), "pasta" (refeito por uma pasta).
// `docs`: todos os materiais (para saber se o nome do arquivo sozinho identifica este; sem isso o nome sozinho não vale).
export async function resolver(doc, docs) {
  if (!doc) return null;
  const d = await disco();
  const plano = planoDoMaterial(doc, contagemDeNomes(docs));
  if (!plano.length) return null;
  const existe = await existemEmLotes(d, plano.map((x) => x[0]));
  const i = existe.findIndex(Boolean);
  const antes = achadoCompleto(doc.id);
  conferidos.set(doc.id, i >= 0);
  if (i < 0) {
    // Achado das pastas que sumiu: esquece. Escolhido à mão: fica (o disco pode só estar desligado).
    if (antes && antes.o !== "manual") gravarAchado(doc.id, null);
    return null;
  }
  const [caminho, via] = plano[i];
  if (via === "pasta" && !(antes && antes.o === "manual")) { if (!antes || antes.c !== caminho) gravarAchado(doc.id, caminho, "pasta"); }
  else if (via !== "pasta" && antes && antes.o !== "manual" && antes.c !== caminho) gravarAchado(doc.id, null);
  return { caminho, via, manual: via === "local" && !!(antes && antes.o === "manual") };
}

// Quantos materiais com PDF vinculado têm o arquivo neste aparelho? Confere em lotes e guarda o resultado por
// alguns segundos (a tela de Configurações pergunta a cada vez que é aberta).
let cacheSituacao = null;
// O que a última conferência viu, por material (true = o arquivo existe neste computador). Só para a tela
// decidir rótulos sem esperar o disco; desconhecido = undefined.
const conferidos = new Map();
export function conferidoAqui(docId) { return conferidos.get(docId); }
export async function situacao(docs, { aoProgresso } = {}) {
  const com = (docs || []).filter((x) => x && x.caminhoOriginal && /\.pdf$/i.test(x.caminhoOriginal));
  const chave = JSON.stringify([raizes(), com.map((x) => [x.id, x.caminhoOriginal, achadoLocal(x.id)])]);
  if (cacheSituacao && cacheSituacao.chave === chave && Date.now() - cacheSituacao.em < VALIDADE_SITUACAO_MS) return cacheSituacao.valor;
  const d = await disco();
  const nomes = contagemDeNomes(docs);
  const planos = com.map((doc) => planoDoMaterial(doc, nomes));
  const todos = planos.flat().map((x) => x[0]);
  const existe = [];
  for (let i = 0; i < todos.length; i += LOTE) {
    existe.push(...(await d.existem(todos.slice(i, i + LOTE))));
    if (aoProgresso) aoProgresso(Math.min(1, (i + LOTE) / Math.max(1, todos.length)));
  }
  let p = 0; const faltam = []; let achadosN = 0;
  com.forEach((doc, i) => {
    const n = planos[i].length;
    const ix = existe.slice(p, p + n).findIndex(Boolean);
    if (ix >= 0) {
      achadosN++; conferidos.set(doc.id, true);
      const [c, via] = planos[i][ix]; const a = achadoCompleto(doc.id);
      if (via === "pasta" && !(a && a.c === c)) gravarAchado(doc.id, c, "pasta");
    } else { conferidos.set(doc.id, false); faltam.push({ id: doc.id, titulo: doc.titulo || nomeDoArquivo(doc.caminhoOriginal), arquivo: nomeDoArquivo(doc.caminhoOriginal) }); }
    p += n;
  });
  const valor = { total: com.length, achados: achadosN, faltam };
  cacheSituacao = { chave: JSON.stringify([raizes(), com.map((x) => [x.id, x.caminhoOriginal, achadoLocal(x.id)])]), em: Date.now(), valor };
  return valor;
}

// Varre as pastas deste aparelho e casa os materiais que ainda não têm arquivo, pelo nome.
// Regras para não atribuir o PDF errado:
//  - o mesmo arquivo nunca vai para dois materiais;
//  - nome IGUAL em vários arquivos: vale o de pasta final igual à da referência; empate = ambíguo;
//  - só o nome (sem nenhuma pasta em comum) vale apenas se nenhum outro material tem esse nome de arquivo.
export async function reencontrar(docs, { aoProgresso } = {}) {
  const d = await disco();
  const rs = raizes();
  if (!rs.length) return { achados: 0, ambiguos: [], faltam: [], semPasta: true, varridos: 0, pastasComErro: [], truncadas: [] };
  const indice = new Map(); let varridos = 0; const pastasComErro = []; const truncadas = [];
  for (let i = 0; i < rs.length; i++) {
    let r = null;
    try { r = await d.listar(rs[i]); } catch (_) { pastasComErro.push(rs[i]); }
    const itens = r && Array.isArray(r.itens) ? r.itens : [];
    if (r && r.truncado) truncadas.push(rs[i]);
    for (const it of itens) {
      const k = chaveNome(nomeDoArquivo(it.caminho));
      if (!indice.has(k)) indice.set(k, new Map());
      indice.get(k).set(chaveCaminho(it.caminho), it.caminho); // pastas aninhadas listam o mesmo arquivo duas vezes
    }
    varridos += itens.length;
    if (aoProgresso) aoProgresso((i + 1) / rs.length);
  }
  const antes = await situacao(docs);
  const pend = new Set(antes.faltam.map((x) => x.id));
  const nomes = contagemDeNomes(docs);
  const usados = new Set();
  for (const doc of docs || []) { const a = achadoLocal(doc.id); if (a && !pend.has(doc.id)) usados.add(chaveCaminho(a)); }
  let achadosN = 0; const ambiguos = []; const faltam = [];
  for (const doc of docs || []) {
    if (!pend.has(doc.id)) continue;
    const mapa = indice.get(chaveNome(nomeDoArquivo(doc.caminhoOriginal)));
    const cands = mapa ? [...mapa.values()].filter((c) => !usados.has(chaveCaminho(c))) : [];
    const info = { id: doc.id, titulo: doc.titulo, arquivo: nomeDoArquivo(doc.caminhoOriginal) };
    if (!cands.length) { faltam.push(info); continue; }
    const ref = partes(doc.caminhoOriginal).reverse();
    const pontos = cands.map((c) => { const s = partes(c).reverse(); let n = 0; while (n < s.length && n < ref.length && chaveNome(s[n]) === chaveNome(ref[n])) n++; return n; });
    const melhor = Math.max(...pontos);
    const topo = cands.filter((_, i) => pontos[i] === melhor);
    const soNome = melhor <= 1; // só o nome do arquivo coincide
    if (topo.length === 1 && (!soNome || nomeUnico(doc, nomes))) { gravarAchado(doc.id, topo[0], "pasta"); usados.add(chaveCaminho(topo[0])); achadosN++; }
    else ambiguos.push({ ...info, opcoes: topo });
  }
  return { achados: achadosN, ambiguos, faltam, semPasta: false, varridos, pastasComErro, truncadas };
}

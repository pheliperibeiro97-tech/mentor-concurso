// Camada de persistência com adaptador "pluggable".
// - Em desktop (Tauri): grava/lê o estado no SQLite via comandos Rust.
// - No navegador (testes/dev): usa localStorage com a MESMA API.
// O resto do app não sabe qual backend está ativo.

const STORAGE_KEY = "mentor_concurso_state";

function isTauri() {
  // Tauri v2: __TAURI__ só existe com withGlobalTauri; __TAURI_INTERNALS__ sempre existe no webview.
  return typeof window !== "undefined" && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__);
}

// Segredos (chave da IA, senha do cofre) no Gerenciador de Credenciais do Windows: ver
// src/segredos.js. Só no desktop; na web continuam no IndexedDB.
import { criarGuardaSegredos, configSemSegredos } from "./segredos.js";
const guardaSegredos = criarGuardaSegredos({
  ler: (nome) => tauriInvoke("segredo_ler", { nome }),
  gravar: (nome, valor) => tauriInvoke("segredo_gravar", { nome, valor }),
  apagar: (nome) => tauriInvoke("segredo_apagar", { nome }),
});

async function tauriInvoke(cmd, args) {
  // Import dinâmico para não quebrar no navegador (onde o módulo não existe).
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke(cmd, args);
}

// ---- IndexedDB (navegador): aguenta centenas de MB, ao contrário do localStorage (~5–10MB).
// Guarda o estado JSON inteiro numa única chave. Materiais (PDF/imagem) deixam de estourar a cota.
const IDB_NAME = "mentor_concurso";
const IDB_STORE = "kv";
const IDB_BLOBS = "blobs"; // binários dos materiais, FORA do estado (ver blobs abaixo)
const IDB_KEY = "state";
const temIndexedDB = () => typeof indexedDB !== "undefined";

function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      if (!db.objectStoreNames.contains(IDB_BLOBS)) db.createObjectStore(IDB_BLOBS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function idbReq(modo, fn, nomeStore = IDB_STORE) {
  return idbOpen().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(nomeStore, modo);
        const store = tx.objectStore(nomeStore);
        let resultado;
        const r = fn(store);
        if (r) r.onsuccess = () => (resultado = r.result);
        tx.oncomplete = () => resolve(resultado);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}
const idbGet = (k) => idbReq("readonly", (s) => s.get(k));
const idbPut = (k, v) => idbReq("readwrite", (s) => s.put(v, k));
const idbDel = (k) => idbReq("readwrite", (s) => s.delete(k));

export function backendName() {
  if (isTauri()) return "SQLite (Tauri)";
  return temIndexedDB() ? "IndexedDB (navegador)" : "localStorage (navegador)";
}

// ---- UMA ABA POR VEZ (web) --------------------------------------------------------------
// Cada aba mantém o estado inteiro na memória e o reescreve inteiro a cada mudança. Duas abas
// abertas viravam last-write-wins: a segunda gravava por cima de tudo o que a primeira tinha
// feito desde que ela carregou, sem erro e sem aviso. É fácil de acontecer: o PWA no celular e
// a mesma URL aberta no navegador contam como duas.
//
// Web Locks é a ferramenta certa: o lock é da ORIGEM, o navegador o solta sozinho quando a aba
// morre (nada de "trava fantasma" depois de um fechamento sujo) e não exige coordenação.
// Quem não tem a API (Safari antigo) segue como antes: melhor um app que funciona sem a guarda
// do que um app que se recusa a abrir.
let liberarDono = null;
export async function tentarSerAbaDona() {
  try {
    if (isTauri() || !navigator.locks?.request) return true; // desktop tem um processo só
    return await new Promise((resolve) => {
      let resolvido = false;
      navigator.locks.request("mentor_concurso_aba", { ifAvailable: true }, (lock) => {
        if (!lock) { resolve(false); return; } // outra aba já é a dona
        resolve(true);
        resolvido = true;
        // A promessa devolvida SEGURA o lock: ela só resolve quando esta aba desistir dele.
        return new Promise((soltar) => { liberarDono = soltar; });
      }).catch(() => { if (!resolvido) resolve(true); });
    });
  } catch (_) {
    return true;
  }
}
// Usado quando o usuário escolhe "assumir nesta aba" na outra ponta, e no encerramento.
export function soltarAbaDona() {
  if (liberarDono) { liberarDono(); liberarDono = null; }
}

// ---- ESPAÇO no navegador ----------------------------------------------------------------
// Sem `storage.persist()`, o navegador trata os dados do app como cache descartável: o Safari
// apaga o que não foi tocado por alguns dias e o Chrome despeja sob pressão de disco. Quem
// guarda uma biblioteca de cursinho inteira num PWA descobre isso do pior jeito.
// Chamado uma vez no boot da web. Não pede nada ao usuário: o navegador concede sozinho quando
// o app foi instalado ou tem engajamento, e nega em silêncio quando não.
export async function pedirArmazenamentoPersistente() {
  try {
    if (isTauri() || !navigator.storage?.persist) return null;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch (_) {
    return null;
  }
}

// Quanto o app já ocupa e quanto o navegador ainda concede: `{usadoMB, cotaMB, pctUsado}`.
// Serve para a tela avisar ANTES de estourar, em vez de a gravação falhar no meio de um import
// de 400 apostilas. `null` quando o navegador não informa (Safari costuma não informar).
export async function espacoDoNavegador() {
  try {
    if (isTauri() || !navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    if (!quota) return null;
    return {
      usadoMB: Math.round((usage || 0) / 1048576),
      cotaMB: Math.round(quota / 1048576),
      pctUsado: Math.round(((usage || 0) / quota) * 100),
      persistente: !!(await navigator.storage.persisted?.()),
    };
  } catch (_) {
    return null;
  }
}

// Devolve `{ estado, falhou, erro }`.
//
// A distinção entre `estado: null, falhou: false` (aparelho novo, legítimo) e
// `estado: null, falhou: true` (não consegui ler o que está lá) é a coisa mais importante
// deste arquivo. Antes os dois casos devolviam `null` e eram indistinguíveis: uma leitura
// que falhava — banco corrompido, JSON truncado, IndexedDB bloqueado — fazia o app abrir
// como se fosse a primeira vez, e a PRIMEIRA gravação apagava o banco bom por cima.
export async function loadState() {
  try {
    if (isTauri()) {
      const json = await tauriInvoke("load_state");
      const estado = json ? JSON.parse(json) : null;
      if (estado) await guardaSegredos.aoCarregar(estado);
      return { estado, falhou: false, erro: null };
    }
    if (temIndexedDB()) {
      const v = await idbGet(IDB_KEY);
      if (v != null) return { estado: typeof v === "string" ? JSON.parse(v) : v, falhou: false, erro: null };
      // Migração ÚNICA: estado antigo no localStorage → IndexedDB.
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        try { await idbPut(IDB_KEY, raw); localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        return { estado: JSON.parse(raw), falhou: false, erro: null };
      }
      return { estado: null, falhou: false, erro: null };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    return { estado: raw ? JSON.parse(raw) : null, falhou: false, erro: null };
  } catch (err) {
    console.error("Falha ao carregar estado:", err);
    return { estado: null, falhou: true, erro: err };
  }
}

// O `texto` do material é o JOIN das `paginas` (o init o recompõe com recomputarTextoDoc, e a
// sincronização já o retira do snapshot pelo mesmo motivo). Gravar os dois é guardar o mesmo
// conteúdo duas vezes: medido na base com as 17 apostilas do cursinho, 17,4 MB de um estado de
// 42,9 MB. E o estado inteiro é reescrito a CADA mudança — tirar isso derrubou o
// `JSON.stringify` de 558 ms para 371 ms por gravação.
// A cópia é RASA: troca só o campo `texto`; `paginas` continua sendo a mesma referência (não há
// cópia de conteúdo), e o objeto vivo em memória não é tocado — quem já leu `d.texto` continua
// enxergando o texto.
// Também tira o ÍNDICE SEMÂNTICO: ele mora na chave `emb:<perfil>` (o store grava e restaura),
// e cada trecho carrega um vetor de 768 dimensões — 6,5 KB por trecho no JSON. Só sai daqui
// quando o armazenamento de blobs está disponível; sem ele, o índice continua no estado (é
// melhor um estado gordo do que perder o índice num desktop com binário antigo).
// E tira as PÁGINAS do material (chave `pag:<doc>`, gravada pelo store): são o corpo do
// material — 17,4 MB nas 17 apostilas do cursinho, contra ~1,6 MB de todo o resto do estudo.
// `opts.blobs` existe para o teste (dev/teste-persistencia.mjs) conseguir exercitar os dois
// mundos; em produção vale o `blobsOk` real do módulo.
// FIGURAS do material (Onda 4, 29/11/2026): as descrições das figuras eram 6,9 MB de um estado
// de 8,9 MB, reescritos a cada clique. Passam a morar no MESMO blob das páginas (`pag:<doc>`,
// `{ paginas, figuras }`). Regra de segurança: o estado só deixa de levá-las quando o store
// CONFIRMOU que o blob gravado contém aquela lista — o conjunto abaixo guarda a referência do
// array confirmado. Lista nova (figuras lidas agora, fatia do cofre) é outro array: fica no
// estado até a próxima gravação do blob dar certo. Na dúvida, estado gordo, nunca figura perdida.
export const figurasNoBlob = new WeakSet();

export function estadoParaGravar(state, opts) {
  const comBlobs = opts && opts.blobs !== undefined ? !!opts.blobs : blobsOk;
  const enxugarDoc = (d) => {
    if (!d || typeof d !== "object") return d;
    // `leituraFalhou` é sinal de SESSÃO (não consegui ler as páginas deste material agora), e
    // não um fato do material. Gravá-lo faria a falha de hoje virar estado permanente.
    if (d.leituraFalhou) d = { ...d, leituraFalhou: undefined };
    const temPaginas = Array.isArray(d.paginas) && d.paginas.length > 0;
    if (!temPaginas) return d;
    // `texto` é o join das páginas (o init recompõe); `paginas` mora fora quando há blobs.
    const figurasFora = comBlobs && Array.isArray(d.figuras) && figurasNoBlob.has(d.figuras);
    return {
      ...d,
      texto: "",
      ...(comBlobs ? { paginas: undefined, temPaginas: d.paginas.length } : {}),
      ...(figurasFora ? { figuras: undefined, temFiguras: d.figuras.length } : {}),
    };
  };
  const enxugarDocs = (docs) => (Array.isArray(docs) ? docs.map(enxugarDoc) : docs);
  const enxugarPerfil = (p) => {
    if (!p || typeof p !== "object") return p;
    const out = p.documentos ? { ...p, documentos: enxugarDocs(p.documentos) } : { ...p };
    if (comBlobs) out.embeddings = undefined; // `undefined` some do JSON.stringify
    return out;
  };
  // Segredos já confirmados no cofre do sistema (desktop) saem do config gravado.
  const fora = opts && opts.segredosFora;
  const comConfig = (o) => (fora && fora.size && o && o.config ? { ...o, config: configSemSegredos(o.config, fora) } : o);
  if (Array.isArray(state && state.perfis)) return comConfig({ ...state, perfis: state.perfis.map(enxugarPerfil) });
  if (state && Array.isArray(state.documentos)) return comConfig({ ...state, documentos: enxugarDocs(state.documentos) });
  return comConfig(state);
}

// Por que a última gravação falhou. O `saveState` devolve booleano (é o que os chamadores
// esperam), mas a tela precisa dizer ao aluno o que aconteceu: "acabou o espaço" e "o programa
// não conseguiu escrever" pedem reações diferentes.
let ultimoErro = null;
export function ultimoErroDeGravacao() {
  return ultimoErro;
}
// `true` quando a falha foi de ESPAÇO (cota do navegador estourada / disco cheio). É a causa
// mais provável numa biblioteca de cursinho e a única que o aluno resolve sozinho.
export function ehErroDeEspaco(err) {
  const nome = (err && (err.name || err.constructor?.name)) || "";
  const msg = String((err && err.message) || err || "");
  return nome === "QuotaExceededError" || /quota|storage|espa[çc]o|disk|full|no space/i.test(msg);
}

export async function saveState(state) {
  let segredosFora = null;
  if (isTauri()) {
    try { segredosFora = await guardaSegredos.antesDeGravar(state); } catch (_) { segredosFora = null; }
  }
  const json = JSON.stringify(estadoParaGravar(state, segredosFora ? { segredosFora } : undefined));
  try {
    if (isTauri()) {
      await tauriInvoke("save_state", { json });
    } else if (temIndexedDB()) {
      await idbPut(IDB_KEY, json);
    } else {
      localStorage.setItem(STORAGE_KEY, json);
    }
    ultimoErro = null;
    return true;
  } catch (err) {
    // Falha de gravação não pode morrer no console: quem estava estudando não olha o console,
    // e o app seguia se comportando como se tivesse salvado.
    ultimoErro = err;
    console.error("Falha ao salvar estado:", err);
    return false;
  }
}

export async function resetState() {
  try {
    if (isTauri()) {
      await tauriInvoke("save_state", { json: JSON.stringify(null) });
    } else {
      if (temIndexedDB()) { try { await idbDel(IDB_KEY); } catch (_) {} }
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch (err) {
    console.error("Falha ao resetar estado:", err);
  }
}

// ---- BINÁRIOS dos materiais (PDF/imagem), fora do estado -------------------
// O estado é uma única string JSON reescrita a cada gravação; com os PDFs dentro dela, uma
// biblioteca de cursinho (9.026 páginas) daria ~489 MB serializados a CADA mudança —
// medido: 55,4 KB por página com o PDF contra 4,07 KB sem. Guardar o binário numa chave
// própria tira 93% do peso do caminho quente e não custa nada em recurso: o visualizador
// de PDF, o OCR por página e a descrição de figuras continuam funcionando, porque leem o
// binário sob demanda.
//
// Desktop: tabela `kv` do SQLite, chave `blob:<id>` (comandos get_blob/set_blob/del_blob).
// Navegador: object store `blobs` do mesmo IndexedDB.
//
// Se o desktop estiver rodando um binário ANTIGO (sem os comandos), `blobsDisponiveis()`
// passa a false e o store volta a guardar o binário embutido no estado — funciona como
// antes, sem perder arquivo, até o app ser atualizado.
let blobsOk = true;
export function blobsDisponiveis() {
  return blobsOk;
}
// Um blob de MATERIAL é `{pdfData, imgData}` com data URL base64 — a forma que o
// visualizador, o OCR e a Visão consomem. No desktop ele é gravado como BYTES (o Rust
// decodifica): a mesma biblioteca ocupa 288 MB em vez de 383 MB. Os outros blobs (páginas do
// material, índice semântico) são JSON e seguem pelo caminho de texto.
// Material gravado por uma versão anterior continua sendo lido do caminho antigo — não há
// migração forçada; a próxima gravação daquele material já vai em bytes.
const RE_DATA_URL = /^data:([^;,]*);base64,(.*)$/s;
// Chaves que NÃO são binário de material: continuam em JSON (e nem tentam o caminho de bytes).
const ehChaveDeTexto = (id) => /^(pag|emb):/.test(String(id));
function campoBinario(valor) {
  if (!valor || typeof valor !== "object") return null;
  // Um material é PDF ou imagem, nunca os dois. Se algum dia for, o caminho de texto guarda
  // os dois campos e nada se perde — o de bytes guarda um só.
  if (valor.pdfData && valor.imgData) return null;
  for (const campo of ["pdfData", "imgData"]) {
    const m = typeof valor[campo] === "string" ? valor[campo].match(RE_DATA_URL) : null;
    if (m) return { campo: campo === "pdfData" ? "pdf" : "img", mime: m[1] || "application/octet-stream", b64: m[2] };
  }
  return null;
}

// Leitura de blob que DISTINGUE "não existe" de "não consegui ler": devolve
// `{ ok, valor }`. `ok:false` é falha real; `ok:true, valor:null` é ausência legítima.
//
// A diferença importa nas PÁGINAS do material. O `getBlob` engolia o erro e devolvia `null`
// nos dois casos, então o material ficava sem `paginas` em memória — indistinguível de um
// material que nunca teve conteúdo. Ele abria vazio, e quem o visse assim podia mandar
// "Atualizar material", que RELÊ o arquivo e apaga o que a Visão tinha transcrito.
export async function lerBlob(id) {
  if (!id) return { ok: true, valor: null };
  try {
    if (isTauri()) {
      const bin = ehChaveDeTexto(id) ? null : await tauriInvoke("get_blob_bin", { id: String(id) });
      if (bin) {
        const { campo, mime, b64 } = JSON.parse(bin);
        const dataUrl = `data:${mime};base64,${b64}`;
        return { ok: true, valor: { pdfData: campo === "pdf" ? dataUrl : null, imgData: campo === "img" ? dataUrl : null } };
      }
      const txt = await tauriInvoke("get_blob", { id: String(id) });
      return { ok: true, valor: txt ? JSON.parse(txt) : null };
    }
    if (temIndexedDB()) {
      return { ok: true, valor: (await idbReq("readonly", (s) => s.get(String(id)), IDB_BLOBS)) || null };
    }
    return { ok: true, valor: null }; // sem armazenamento de blobs: ausência, não falha
  } catch (err) {
    blobsOk = false;
    console.warn("[blobs] leitura indisponível; o binário fica no estado:", err);
    return { ok: false, valor: null, erro: err };
  }
}

export async function getBlob(id) {
  return (await lerBlob(id)).valor;
}
export async function setBlob(id, valor) {
  if (!id) return false;
  try {
    if (isTauri()) {
      const bin = campoBinario(valor);
      if (bin) {
        await tauriInvoke("set_blob_bin", { id: String(id), campo: bin.campo, mime: bin.mime, b64: bin.b64 });
        return true;
      }
      await tauriInvoke("set_blob", { id: String(id), json: JSON.stringify(valor || {}) });
      return true;
    }
    if (temIndexedDB()) {
      await idbReq("readwrite", (s) => s.put(valor || {}, String(id)), IDB_BLOBS);
      return true;
    }
  } catch (err) {
    blobsOk = false;
    console.warn("[blobs] gravação indisponível; o binário fica no estado:", err);
  }
  return false;
}
export async function delBlob(id) {
  if (!id) return;
  try {
    if (isTauri()) await tauriInvoke("del_blob", { id: String(id) });
    else if (temIndexedDB()) await idbReq("readwrite", (s) => s.delete(String(id)), IDB_BLOBS);
  } catch (err) {
    console.warn("[blobs] remoção falhou:", err);
  }
}

// ---- Arquivo ORIGINAL do material (só desktop) ------------------------------
// Vincular em vez de copiar: o material aponta para onde o arquivo já mora (OneDrive, pasta
// do cursinho). No navegador não existe caminho de arquivo, então `podeVincularArquivo()`
// devolve false e a UI nem oferece.
export function podeVincularArquivo() {
  return isTauri();
}
export async function escolherArquivo() {
  if (!isTauri()) return null;
  try {
    return (await tauriInvoke("escolher_arquivo")) || null;
  } catch (err) {
    console.warn("[arquivo] seletor indisponível:", err);
    return null;
  }
}
// Pasta onde ficam os materiais NESTE computador (cada aparelho tem as suas; ver arquivos-locais.js).
export async function escolherPasta() {
  if (!isTauri()) return null;
  try {
    return (await tauriInvoke("escolher_pasta")) || null;
  } catch (err) {
    console.warn("[pasta] seletor indisponível:", err);
    return null;
  }
}
export async function abrirArquivoNoSistema(caminho) {
  if (!isTauri() || !caminho) return { ok: false, erro: "Disponível só no aplicativo de computador." };
  try {
    await tauriInvoke("abrir_no_sistema", { caminho });
    return { ok: true };
  } catch (err) {
    return { ok: false, erro: String(err && err.message ? err.message : err) };
  }
}

// Bytes do PDF ORIGINAL vinculado (só no aplicativo de computador). Devolve Uint8Array ou null;
// se o app recusar (arquivo sumiu, acima do limite), lança o motivo para o leitor mostrar.
// Lê em pedaços de 4 MB com uma pausa entre eles: a resposta do comando passa pela thread
// principal do app, e um arquivo grande de uma vez só prendia a janela.
const PEDACO_PDF = 4 * 1024 * 1024;
export async function lerPdfOriginal(caminho, { aoProgresso } = {}) {
  if (!isTauri() || !caminho || !/\.pdf$/i.test(caminho)) return null;
  const motivo = (e) => new Error(typeof e === "string" ? e : (e && e.message) || "Não consegui ler o PDF original.");
  let total;
  try { total = Number(await tauriInvoke("tamanho_pdf_original", { caminho })); } catch (e) { throw motivo(e); }
  if (!total) return null;
  const arr = new Uint8Array(total);
  for (let ini = 0; ini < total; ) {
    let r;
    try { r = await tauriInvoke("ler_pdf_original", { caminho, inicio: ini, tamanho: Math.min(PEDACO_PDF, total - ini) }); } catch (e) { throw motivo(e); }
    const pedaco = r instanceof ArrayBuffer ? new Uint8Array(r) : r instanceof Uint8Array ? r : Array.isArray(r) ? new Uint8Array(r) : null;
    if (!pedaco || !pedaco.length) throw new Error("O arquivo mudou durante a leitura. Tente de novo.");
    arr.set(pedaco.subarray(0, total - ini), ini);
    ini += pedaco.length;
    if (aoProgresso) aoProgresso(Math.min(ini, total) / total);
    if (ini < total) await new Promise((res) => setTimeout(res, 0));
  }
  return arr;
}

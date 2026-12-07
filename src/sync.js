// MOTOR da sincronização — puro e testável, sem transporte. Quem transporta é o
// sync-nuvem.js (cofre cifrado por senha).
//
// Aqui vivem: o "peso" de um estado e a guarda anti-perda, a montagem do snapshot que sobe
// (sem binários), a aplicação do que vem da nuvem preservando os binários locais, a decisão
// "o mais recente vence" e as cópias de segurança de conflito.
//
// REGRA DE OURO: PDFs e imagens (binários) NUNCA sobem — só os dados e o TEXTO extraído.
// E ao aplicar o que vem da nuvem, os binários LOCAIS são preservados.
//
// (O "backup extra por arquivo" no Drive/OneDrive, que também morava aqui, foi removido em
// 2026-08-03: ficava conectado falhando em silêncio e o cofre por senha já cobre os três
// aparelhos.)

import { store } from "./store.js";
import { CONFIG_LOCAL, limparConfigLocal } from "./config-local.js";
import { mesclar, mesmoConteudo, marcasNovas, VERSAO_NAO_CAI } from "./mesclagem.js";
import { canonico, docsEmRisco, docsDe } from "./restauracao.js";


const IDB_DB = "mentor-sync";
const IDB_BACKUPS = "backups"; // cópias de segurança tiradas quando há conflito
// Retenção por TEMPO (30 dias), com um teto de quantidade para não crescer sem limite. Antes
// eram os últimos 5, tirados a CADA sincronização: em um dia de uso normal, o backup de um
// conflito de verdade já tinha sido empurrado para fora antes de alguém perceber.
const MAX_BACKUPS = 20;
const RETENCAO_BACKUP_DIAS = 30;


// ---- IndexedDB só para as cópias de segurança de conflito. ----------------------------
function idb() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(IDB_DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_BACKUPS)) db.createObjectStore(IDB_BACKUPS);
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
// Guarda o snapshot (sem binários) do lado que será sobrescrito num conflito; mantém os
// últimos MAX_BACKUPS. Nunca lança (é rede de segurança, não pode quebrar a sync).
export async function guardarBackupConflito(snap, info = {}) {
  try {
    const db = await idb();
    const key = "bkp-" + Date.now();
    // `info` diz o que levou ao backup (quantos conflitos, de qual lado é a cópia), para a
    // tela de restauração mostrar algo mais útil que uma data.
    const resumo = { lado: info.lado || "", conflitos: info.conflitos || 0, dispositivo: (snap && snap._sync && snap._sync.dispositivo) || "", itens: peso(snap) };
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_BACKUPS, "readwrite");
      tx.objectStore(IDB_BACKUPS).put({ em: new Date().toISOString(), resumo, snap }, key);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    const keys = await new Promise((r) => {
      const tx = db.transaction(IDB_BACKUPS, "readonly");
      const rq = tx.objectStore(IDB_BACKUPS).getAllKeys();
      rq.onsuccess = () => r(rq.result || []); rq.onerror = () => r([]);
    });
    const limite = Date.now() - RETENCAO_BACKUP_DIAS * 86400000;
    const ordenadas = keys.sort();
    const velhas = ordenadas.filter((k) => Number(String(k).slice(4)) < limite);
    const excesso = ordenadas.slice(0, Math.max(0, ordenadas.length - MAX_BACKUPS));
    const sobra = [...new Set([...velhas, ...excesso])];
    if (sobra.length) {
      const tx = db.transaction(IDB_BACKUPS, "readwrite");
      sobra.forEach((k) => tx.objectStore(IDB_BACKUPS).delete(k));
    }
  } catch (_) {}
}
// v0.24e (correção): cópia OBRIGATÓRIA antes de uma restauração destrutiva. Diferente da de cima
// (que nunca lança, porque não pode quebrar a sync), esta LANÇA se não conseguir gravar e confere,
// lendo de volta, que a cópia gravada é a mesma (mesmo peso). Quem chama só prossegue com a chave.
// v0.24g: a conferência compara o CONTEÚDO (não só a contagem de itens): a cópia lida de volta tem
// de ser idêntica, por comparação determinística, ao que se pediu para gravar; e cada material
// protegido (`info.docsComConteudo`: os que a restauração apaga ou reverte) tem de estar com as
// páginas e figuras completas na cópia.
function conteudoDoc(snap, id) {
  for (const o of [snap, ...((snap && snap.perfis) || [])]) for (const d of (o && o.documentos) || []) if (d.id === id) return d;
  return null;
}
// Cópia do estado de AGORA, protegida contra a substituição por `alvo`: o snapshot de
// sincronização (que leva só a ficha do material) mais páginas e figuras dos materiais em risco.
// Usada antes de restaurar um backup e antes de desfazer uma restauração.
export function montarCopiaProtegida(state, alvo, dispositivo) {
  const atual = JSON.parse(JSON.stringify(state));
  const ids = docsEmRisco(atual, alvo);
  const conteudo = new Map(docsDe(atual).filter((d) => ids.includes(d.id)).map((d) => [d.id, { paginas: d.paginas, figuras: d.figuras || [] }]));
  const snap = montarSnapshotSync(state, dispositivo);
  for (const d of docsDe(snap)) { const c = conteudo.get(d.id); if (c) { d.paginas = c.paginas; d.figuras = c.figuras; } }
  return { snap, docsComConteudo: ids };
}
export async function guardarCopiaObrigatoria(snap, info = {}) {
  for (const id of info.docsComConteudo || []) {
    const d = conteudoDoc(snap, id);
    if (!d || !Array.isArray(d.paginas)) throw new Error("a cópia ficaria sem o texto de um material que a restauração muda");
  }
  const esperado = canonico(snap);
  const db = await idb();
  const key = "bkp-" + Date.now();
  const resumo = { lado: info.lado || "", tipo: info.tipo || "", conflitos: 0, dispositivo: (snap && snap._sync && snap._sync.dispositivo) || "", itens: peso(snap) };
  await new Promise((res, rej) => {
    const tx = db.transaction(IDB_BACKUPS, "readwrite");
    tx.objectStore(IDB_BACKUPS).put({ em: new Date().toISOString(), resumo, snap }, key);
    tx.oncomplete = res; tx.onerror = () => rej(tx.error || new Error("falha ao gravar a cópia")); tx.onabort = () => rej(tx.error || new Error("gravação da cópia abortada"));
  });
  const lida = await new Promise((res, rej) => {
    const tx = db.transaction(IDB_BACKUPS, "readonly");
    const rq = tx.objectStore(IDB_BACKUPS).get(key);
    rq.onsuccess = () => res(rq.result || null); rq.onerror = () => rej(rq.error || new Error("falha ao conferir a cópia"));
  });
  const conferida = !!(lida && lida.snap) && canonico(lida.snap) === esperado &&
    (info.docsComConteudo || []).every((id) => { const a = conteudoDoc(snap, id), b = conteudoDoc(lida.snap, id); return a && b && canonico(a.paginas) === canonico(b.paginas) && canonico(a.figuras || []) === canonico(b.figuras || []); });
  if (!conferida) {
    // Cópia divergente não fica para trás fingindo ser válida.
    await new Promise((r) => { const tx = db.transaction(IDB_BACKUPS, "readwrite"); tx.objectStore(IDB_BACKUPS).delete(key); tx.oncomplete = r; tx.onerror = r; });
    throw new Error("a cópia gravada não confere com o estado atual");
  }
  return key;
}
// Lista os backups de conflito (mais recente primeiro), SEM o snapshot: só o que a tela mostra.
export async function listarBackupsConflito() {
  try {
    const db = await idb();
    const todos = await new Promise((r) => {
      const tx = db.transaction(IDB_BACKUPS, "readonly");
      const st = tx.objectStore(IDB_BACKUPS);
      const kq = st.getAllKeys(), vq = st.getAll();
      tx.oncomplete = () => r((kq.result || []).map((k, i) => ({ chave: k, em: vq.result[i]?.em, resumo: vq.result[i]?.resumo || null })));
      tx.onerror = () => r([]);
    });
    return todos.sort((a, b) => String(b.chave).localeCompare(String(a.chave)));
  } catch (_) { return []; }
}
export async function lerBackupConflito(chave) {
  try {
    const db = await idb();
    return await new Promise((r) => {
      const tx = db.transaction(IDB_BACKUPS, "readonly");
      const rq = tx.objectStore(IDB_BACKUPS).get(chave);
      rq.onsuccess = () => r(rq.result || null); rq.onerror = () => r(null);
    });
  } catch (_) { return null; }
}

// Retorna o backup de conflito mais recente ({em, snap}) ou null — para a tela exportar.
export async function ultimoBackupConflito() {
  try {
    const db = await idb();
    const keys = await new Promise((r) => {
      const tx = db.transaction(IDB_BACKUPS, "readonly");
      const rq = tx.objectStore(IDB_BACKUPS).getAllKeys();
      rq.onsuccess = () => r(rq.result || []); rq.onerror = () => r([]);
    });
    if (!keys.length) return null;
    const ultima = keys.sort().slice(-1)[0];
    return await new Promise((r) => {
      const tx = db.transaction(IDB_BACKUPS, "readonly");
      const rq = tx.objectStore(IDB_BACKUPS).get(ultima);
      rq.onsuccess = () => r(rq.result || null); rq.onerror = () => r(null);
    });
  } catch (_) { return null; }
}

// ---- Identidade do dispositivo (para o carimbo de "quem salvou por último") ----------------
export function dispositivoId() {
  const sy = (store.get().config && store.get().config.sync) || {};
  if (sy.dispositivo) return sy.dispositivo;
  const id = "disp-" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  store.setSyncMeta({ dispositivo: id });
  return id;
}

// ---- ENGINE (puro e testável) --------------------------------------------------------------

// "Peso" de um estado = total de itens relevantes. Usado pela guarda anti-perda: uma
// sincronização que ENCOLHERIA muito esse total (ex.: máquina vazia sobre uma cheia) não é
// aplicada automaticamente — pede decisão do usuário.
const COLECOES_PESO = ["flashcards", "questoes", "resumos", "missoes", "revisoesTopico", "indicacoes", "documentos", "topicos", "disciplinas", "mapasMentais", "redacoes", "sessoes", "revisoes", "tentativas", "errosManuais", "marcacoes"];
export function peso(snap) {
  if (!snap) return 0;
  const conta = (o) => (o ? COLECOES_PESO.reduce((n, k) => n + (Array.isArray(o[k]) ? o[k].length : 0), 0) : 0);
  // Multi-concurso: as coleções moram dentro de perfis[]. Contar só o topo daria quase
  // zero e a guarda anti-perda nunca dispararia — uma máquina vazia sobrescreveria a cheia.
  return conta(snap) + (snap.perfis || []).reduce((n, p) => n + conta(p), 0);
}
// Encolheria = o lado de origem tem um conjunto relevante (≥8 itens) e o destino ficaria com
// menos da METADE disso. Pega o caso clássico do "máquina zerada sobrescreve a cheia".
// Exportada para o transporte de nuvem (sync-nuvem.js) reusar a MESMA guarda anti-perda.
export function encolheria(de, para) {
  return de >= 8 && para < Math.ceil(de * 0.5);
}

// "Peso de TEXTO" = total de caracteres do conteúdo extraído (páginas do material, ou o
// texto direto onde não há páginas). Existe porque o `peso()` por item NÃO PEGA o caso real
// de 2026-08-09: um aparelho manteve os MESMOS 21 documentos (a contagem bateu), mas o
// conteúdo de DENTRO deles tinha sumido (bug de importarBackup) — "subiu" por cima do cofre
// bom porque nenhuma coleção encolheu. Preciso pesar o que está dentro do documento, não só
// quantos documentos existem.
export function pesoTexto(snap) {
  if (!snap) return 0;
  const conta = (o) => {
    if (!o || !Array.isArray(o.documentos)) return 0;
    let n = 0;
    for (const d of o.documentos) {
      // No envelope v3 as páginas não viajam: quem responde pelo peso é a ficha do conteúdo.
      // Sem este ramo, o primeiro snapshot no formato novo pareceria uma perda total de texto
      // e a guarda barraria a própria migração.
      if (d && d.conteudo && typeof d.conteudo.chars === "number" && !Array.isArray(d.paginas)) n += d.conteudo.chars;
      else if (Array.isArray(d.paginas)) for (const p of d.paginas) n += p && p.texto ? p.texto.length : 0;
      else if (typeof d.texto === "string") n += d.texto.length;
    }
    return n;
  };
  return conta(snap) + (snap.perfis || []).reduce((n, p) => n + conta(p), 0);
}
// Mesma lógica do encolheria(), mas para o peso de texto — limiar mais alto (50 mil
// caracteres ≈ um material pequeno) porque um app sem nenhum material ainda é uso legítimo.
export function encolheriaTexto(de, para) {
  return de >= 50000 && para < Math.ceil(de * 0.5);
}

// Chaves de config que são do APARELHO, não da conta: cada máquina escolhe o seu provedor
// de IA (o Claude Code local só existe no desktop; o celular precisa do Gemini). Enquanto
// subiam junto, escolher um provedor num aparelho o empurrava para o outro, onde não
// funcionava — e a chave de API viajava no cofre à toa.
// A lista mora em `config-local.js` porque o backup compartilhável precisa da MESMA: enquanto
// ela só existia aqui, o cofre subia limpo e o backup saía com a chave do Gemini e a senha do
// cofre dentro, num arquivo que a interface anuncia como seguro para compartilhar.
// Caches DERIVÁVEIS que não são dado do usuário e pesam muito no cofre: o índice semântico
// (768 números por trecho, ~6,4 KB cada, regenerável a partir do próprio material) e o
// checklist da banca (o edital oficial verbatim, guardado só para conferir cobertura). Já
// saem do backup compartilhável por `limparMaterialDaFatia`; o snapshot faltava.
const INDICE_VAZIO = () => ({ modelo: "", itens: [], fontes: {} });
const CHECKLIST_VAZIO = () => ({ conferidoEm: null, itens: [] });

// Snapshot para a nuvem: clona o estado e REMOVE o que não é dado do usuário — os binários
// (pdfData/imgData), o índice semântico, o checklist do edital e a config local do aparelho.
// Mantém texto/páginas. Carimba metadados de sync no topo.
// ---- CONTEÚDO SOB DEMANDA (envelope v3) ------------------------------------------------
// O peso do cofre é o texto das páginas, e ele quase nunca muda: uma sessão de estudo mexe em
// revisões e questões, não em apostila. Separar o conteúdo do esqueleto faz o snapshot voltar
// a ser pequeno (metadados de 496 materiais cabem em ~2 MB) e faz a subida ser incremental —
// só o material cujo hash mudou sobe de novo.

// Hash barato e determinístico (FNV-1a de 32 bits em hex) do conteúdo do material. Não é
// criptográfico: serve para responder "este material mudou desde a última vez?".
function hashTexto(txt) {
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16);
}

// A FICHA do conteúdo, que fica no snapshot no lugar das páginas.
// `chars` existe para a guarda anti-perda continuar funcionando: sem ele, `pesoTexto` veria
// todo material como vazio e o primeiro sync no formato novo pareceria uma perda total.
export function fichaConteudo(doc) {
  const paginas = Array.isArray(doc.paginas) ? doc.paginas : [];
  let chars = 0;
  let sementes = "";
  for (const p of paginas) {
    const t = (p && p.texto) || "";
    chars += t.length;
    // Amostra por página em vez do texto inteiro: percorrer 112 MB a cada sincronização é caro
    // e desnecessário. Mas só pontas + tamanho deixaria passar uma troca NO MEIO que preserve o
    // comprimento, então entram também o miolo e uma soma esparsa (1 caractere a cada 64) —
    // ~1,7 milhão de operações para a biblioteca inteira, na casa dos milissegundos.
    let soma = 0;
    for (let i = 0; i < t.length; i += 64) soma = (soma + t.charCodeAt(i) * (i + 1)) >>> 0;
    const meio = t.length > 48 ? t.slice(Math.floor(t.length / 2) - 12, Math.floor(t.length / 2) + 12) : "";
    sementes += (p && p.n) + ":" + t.length + ":" + soma + ":" + t.slice(0, 24) + meio + t.slice(-24) + "|";
  }
  const figs = Array.isArray(doc.figuras) ? doc.figuras : [];
  return { n: paginas.length, chars, figuras: figs.length, hash: hashTexto(sementes + "#" + figs.length) };
}

// O que viaja em objeto próprio, por material. As descrições de figura vêm aqui e NÃO no
// snapshot: no estado elas existem duas vezes (em `figuras[].descricao` e coladas no texto da
// página), e mandar as duas cópias custava 5,9 MB por sincronização.
export function fatiaConteudo(doc) {
  return {
    v: 1,
    docId: doc.id,
    paginas: Array.isArray(doc.paginas) ? doc.paginas : [],
    figuras: Array.isArray(doc.figuras) ? doc.figuras : [],
    ficha: fichaConteudo(doc),
  };
}

// Percorre topo e perfis devolvendo [{doc, ficha}] de todo material que tem conteúdo próprio.
export function materiaisComConteudo(state) {
  // DEDUPLICA por id. `state.documentos` é um ACESSOR que roteia para o perfil ativo, então
  // varrer o topo e depois os perfis encontra o MESMO material duas vezes — e ele subiria
  // duas vezes. Apareceu na migração real: "Enviando materiais… 720 de 990" com 495 materiais.
  const vistos = new Set();
  const saida = [];
  const varrer = (o) => {
    for (const d of (o && o.documentos) || []) {
      if (!d || vistos.has(d.id)) continue;
      vistos.add(d.id);
      if (Array.isArray(d.paginas) && d.paginas.length) saida.push(d);
    }
  };
  varrer(state);
  (state.perfis || []).forEach(varrer);
  return saida;
}

export function montarSnapshotSync(state, dispositivo) {
  // O cofre é da CONTA: sobe o app inteiro, com TODOS os concursos. Uma senha, um cofre —
  // o aparelho que a digitar recebe tudo. (Um cofre por concurso gastaria uma escrita por
  // concurso a cada sincronização e subiria o conteúdo compartilhado repetido.)
  const snap = JSON.parse(JSON.stringify(state));
  // Binários e caches NUNCA sobem, e eles moram dentro de cada concurso — varrer só o topo
  // deixaria os PDFs e o índice passarem.
  const semBinarios = (o) => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o.documentos)) {
      o.documentos = o.documentos.map((d) => {
        // `texto` é o join de `paginas` (recomputarTextoDoc) — a MESMA coisa duas vezes.
        // Medido no edital do 192º: 158.098 caracteres em `texto` e 158.020 nas páginas
        // concatenadas, idênticos. Sobe só as páginas; quem recebe reconstrói o `texto` no
        // backfill do init(). Onde não há páginas (texto colado, imagem), `texto` é o campo
        // primário e vai inteiro.
        const temPaginas = Array.isArray(d.paginas) && d.paginas.length > 0;
        // `temPdf`/`temImg` dizem se ESTE aparelho tem o arquivo — e o arquivo não viaja.
        // Subir os sinais faria o celular anunciar "Abrir PDF" para algo que não tem.
        const base = { ...d, pdfData: null, imgData: null, temPdf: false, temImg: false, ...(temPaginas ? { texto: "" } : {}) };
        // CONTEÚDO SOB DEMANDA: as páginas (e as descrições de figura, que moram nelas) saem
        // do snapshot e viram um objeto próprio por material — ver `fatiaConteudo`. O que fica
        // aqui é só a FICHA (`d.conteudo`): quantas páginas, quantos caracteres e o hash, que
        // é o que permite decidir se o material precisa ser rebaixado.
        // Medido em 20/08/2026: o snapshot inteiro tinha 128,6 MB, dos quais 112,7 MB eram
        // texto de página e 5,9 MB as descrições de figura repetidas (elas já estão coladas no
        // texto da página). Mandar tudo junto obrigava o iPad a decifrar e fazer JSON.parse de
        // 128 MB para abrir UMA aula — o caminho para o app virar só-desktop.
        // Material sem conteúdo NESTE aparelho (ainda não baixado): a ficha leva marcas que são
        // só daqui (pendente, desatualizado, baixadoHash). Subi-las faria a mesclagem ver
        // "mudou" onde nada mudou, só porque um aparelho baixou e o outro não. Quem recebe
        // recalcula essas marcas em `aplicarRemoto`.
        if (!temPaginas) {
          if (base.conteudo && typeof base.conteudo === "object") {
            const { n, chars, figuras, hash } = base.conteudo;
            base.conteudo = { n, chars, figuras, hash };
          }
          return base;
        }
        base.paginas = null;
        base.figuras = null;
        base.conteudo = fichaConteudo(d);
        return base;
      });
    }
    if (o.embeddings) o.embeddings = INDICE_VAZIO();
    if (o.editalOficial) o.editalOficial = CHECKLIST_VAZIO();
  };
  semBinarios(snap);
  (snap.perfis || []).forEach(semBinarios);
  // Metadados LOCAIS de cada máquina (handle, dispositivo, base, status, a SENHA da nuvem e
  // a configuração de IA). Nunca sincronizam.
  limparConfigLocal(snap);
  snap._sync = {
    app: "mentor-concurso",
    versao: VERSAO_NAO_CAI, // 2 desde a v0.29: o app conhece a marca «Não cai» (ver mesclagem.js)
    // Carimbo = última modificação REAL dos dados (não "agora"), senão a máquina pareceria
    // sempre a mais nova e nunca baixaria. Sem modificadoEm (estado novo) → epoch.
    atualizadoEm: state.modificadoEm || new Date(0).toISOString(),
    dispositivo: dispositivo || "?",
  };
  return snap;
}

// Aplica o estado REMOTO sobre o LOCAL preservando os binários locais (os PDFs/imagens
// ficam só na máquina de quem importou; o sync nunca os carrega nem os apaga).
// Devolve o ESTADO COMPLETO (com todos os concursos) pronto para importarBackup.
export function aplicarRemoto(localState, remoto) {
  const novo = JSON.parse(JSON.stringify(remoto));
  // Adota o carimbo do remoto como "última modificação" local, para não re-subir em seguida.
  novo.modificadoEm = (remoto._sync && remoto._sync.atualizadoEm) || novo.modificadoEm || new Date().toISOString();
  delete novo._sync;
  // Os PDFs/imagens ficam só na máquina que importou. Os ids de documento são únicos entre
  // concursos, então um índice só resolve — e ele varre topo E perfis, dos dois lados,
  // porque o remoto pode vir no formato antigo (plano) e o local no novo.
  const binPorId = {};
  const coletar = (o) => {
    for (const d of (o && o.documentos) || []) {
      binPorId[d.id] = {
        pdfData: d.pdfData || null,
        imgData: d.imgData || null,
        // Os binários já moram fora do estado; o que precisa voltar são os SINAIS de que
        // este aparelho tem o arquivo (o remoto sempre os manda desligados).
        temPdf: !!(d.temPdf || d.pdfData),
        temImg: !!(d.temImg || d.imgData),
        // v3: o conteúdo (páginas + figuras) também não viaja no snapshot. Guardo o que este
        // aparelho já tem para devolvê-lo intacto — sem isto, a máquina que TEM a biblioteca
        // inteira a perderia ao baixar um esqueleto legítimo.
        paginas: Array.isArray(d.paginas) ? d.paginas : null,
        figuras: Array.isArray(d.figuras) ? d.figuras : null,
        ficha: Array.isArray(d.paginas) && d.paginas.length ? fichaConteudo(d) : null,
        // `baixadoHash` é marca LOCAL ("este conteúdo veio do cofre e eu não mexi") e por isso
        // não vem no remoto. Sem devolvê-la, o aparelho esqueceria a origem a cada
        // sincronização e voltaria a se achar dono do conteúdo — podendo reenviar uma versão
        // velha por cima da de outro aparelho.
        baixadoHash: (d.conteudo && d.conteudo.baixadoHash) || null,
      };
    }
  };
  coletar(localState);
  (localState.perfis || []).forEach(coletar);
  const devolver = (o) => {
    if (!o || !Array.isArray(o.documentos)) return;
    o.documentos = o.documentos.map((d) => {
      const bin = binPorId[d.id];
      const saida = bin
        ? { ...d, pdfData: bin.pdfData, imgData: bin.imgData, temPdf: bin.temPdf, temImg: bin.temImg }
        : { ...d, pdfData: d.pdfData || null, imgData: d.imgData || null, temPdf: !!d.temPdf, temImg: !!d.temImg };
      // Conteúdo: o remoto v3 traz só a ficha. Se o que este aparelho já tem casa com o hash
      // dela, fica o local (nada trafega). Se não casa — ou se não há nada local —, o material
      // fica marcado como pendente e o conteúdo é buscado sob demanda, ao abrir.
      if (saida.conteudo && !Array.isArray(saida.paginas)) {
        const mesmo = bin && bin.ficha && bin.ficha.hash === saida.conteudo.hash;
        if (mesmo) {
          saida.paginas = bin.paginas;
          saida.figuras = bin.figuras;
          saida.conteudo = { ...saida.conteudo, pendente: false, desatualizado: false, baixadoHash: bin.baixadoHash || null };
        } else if (bin && Array.isArray(bin.paginas) && bin.paginas.length) {
          // Este aparelho TEM uma versão do conteúdo, só que velha (o hash da nuvem é outro).
          // Jogá-la fora deixaria o usuário sem poder ler um material que ele lia — pior ainda
          // sem rede. Fica a versão local, marcada como desatualizada: a leitura seguinte
          // busca a nova, e até lá há o que ler.
          saida.paginas = bin.paginas;
          saida.figuras = bin.figuras;
          saida.conteudo = { ...saida.conteudo, pendente: false, desatualizado: true, baixadoHash: bin.baixadoHash || null };
        } else {
          saida.paginas = null;
          saida.figuras = null;
          saida.conteudo = { ...saida.conteudo, pendente: true, desatualizado: false };
        }
      }
      return saida;
    });
  };
  devolver(novo);
  (novo.perfis || []).forEach(devolver);
  // O índice semântico e o checklist do edital também não viajam: o remoto os traz VAZIOS.
  // Sem devolver os locais, cada sincronização apagaria o índice que este aparelho gastou
  // cota do Gemini para construir — e a conferência de cobertura já feita.
  const cachePorPerfil = {};
  const coletarCache = (o, chave) => {
    if (!o || typeof o !== "object") return;
    cachePorPerfil[chave] = { embeddings: o.embeddings, editalOficial: o.editalOficial };
  };
  coletarCache(localState, "@topo");
  (localState.perfis || []).forEach((p) => coletarCache(p, p.id));
  const devolverCache = (o, chave) => {
    if (!o || typeof o !== "object") return;
    const c = cachePorPerfil[chave];
    // Perfil que só existe no remoto não tem cache local: fica vazio e o aparelho reindexa.
    if (c && c.embeddings) o.embeddings = c.embeddings;
    if (c && c.editalOficial) o.editalOficial = c.editalOficial;
  };
  devolverCache(novo, "@topo");
  (novo.perfis || []).forEach((p) => devolverCache(p, p.id));
  // Preserva os metadados de sync e a config de IA LOCAIS (cada máquina tem os seus, incl. a
  // senha da nuvem); o remoto não os traz (foram removidos no snapshot).
  novo.config = { ...(novo.config || {}) };
  for (const k of CONFIG_LOCAL) {
    const local = localState.config && localState.config[k];
    if (local !== undefined) novo.config[k] = local;
  }
  return novo;
}

// Decide o que fazer comparando o carimbo de tempo (newest-wins, com tolerância).
// Retorna "subir" (local é mais novo / não há remoto), "baixar" (remoto é mais novo) ou
// "igual" (mesmo carimbo).
export function decidir(localSnap, remoto) {
  if (!remoto || !remoto._sync) return "subir";
  const tl = Date.parse(localSnap?._sync?.atualizadoEm || 0) || 0;
  const tr = Date.parse(remoto._sync.atualizadoEm || 0) || 0;
  if (tr > tl) return "baixar";
  if (tl > tr) return "subir";
  return "igual";
}


// ---- CICLO DE SINCRONIZAÇÃO (puro) ------------------------------------------------------
// Substitui o "o mais recente vence" (`decidir`, mantido só por compatibilidade de testes).
// Mescla base, local e remoto (src/mesclagem.js) e diz o que cada lado precisa receber:
//   acao "igual"  → nada muda em lugar nenhum
//        "baixar" → só este aparelho recebe o resultado
//        "subir"  → só a nuvem recebe
//        "ambos"  → os dois
// `guarda` liga quando o resultado encolheria muito um dos lados (a mesma guarda anti-perda de
// antes, agora como segunda rede: a mesclagem não apaga nada que alguém não tenha apagado).
export const FORMATO_SYNC = 2;
export function cicloSync({ base, localSnap, remoto, agora = new Date().toISOString(), dispositivo = "?" }) {
  if (!remoto) {
    const mesclado = JSON.parse(JSON.stringify(localSnap));
    mesclado._sync = { ...(mesclado._sync || {}), formato: FORMATO_SYNC };
    // Cofre vazio: a nuvem recebe tudo, este aparelho não muda.
    return { acao: "subir", criar: true, mudaLocal: false, mudaRemoto: true, mesclado, conflitos: [], perguntas: [], orfaos: [], guarda: false };
  }
  const m = mesclar({ base, local: localSnap, remoto, agora });
  const mesclado = m.estado;
  const mudaLocal = !mesmoConteudo(mesclado, localSnap);
  const mudaRemoto = !mesmoConteudo(mesclado, remoto) || marcasNovas(mesclado, remoto).length > 0;
  mesclado._sync = {
    ...mesclado._sync,
    app: "mentor-concurso",
    versao: VERSAO_NAO_CAI, // 2 desde a v0.29: o app conhece a marca «Não cai» (ver mesclagem.js)
    formato: FORMATO_SYNC,
    // Se a nuvem não muda, o carimbo é o dela (senão os aparelhos se achariam sempre "novos").
    atualizadoEm: mudaRemoto ? agora : (remoto._sync && remoto._sync.atualizadoEm) || agora,
    dispositivo: mudaRemoto ? dispositivo : (remoto._sync && remoto._sync.dispositivo) || dispositivo,
  };
  const acao = mudaLocal && mudaRemoto ? "ambos" : mudaLocal ? "baixar" : mudaRemoto ? "subir" : "igual";
  const pm = peso(mesclado), tm = pesoTexto(mesclado);
  const guarda =
    (mudaLocal && (encolheria(peso(localSnap), pm) || encolheriaTexto(pesoTexto(localSnap), tm))) ||
    (mudaRemoto && (encolheria(peso(remoto), pm) || encolheriaTexto(pesoTexto(remoto), tm)));
  return { acao, mudaLocal, mudaRemoto, mesclado, conflitos: m.conflitos, perguntas: m.perguntas, orfaos: m.orfaos, apagados: m.apagados, guarda };
}

// ---- API de alto nível usada pela tela -----------------------------------------------------









// MESCLAGEM EM 3 VIAS do sync (Onda 1 da reconstrução, especificação em 29/11/2026).
//
// Puro: não toca em rede, store nem IndexedDB. Recebe três snapshots (os mesmos que
// `montarSnapshotSync` produz) e devolve o estado mesclado e um relatório.
//
// Por que existe (achado A1): `decidir()` aplicava "o mais recente vence" ao estado INTEIRO.
// Dois aparelhos que editavam coisas diferentes perdiam o trabalho do que sincronizasse por
// último, sem pergunta. Reproduzido em dev/teste-sync-divergencia.mjs.
//
// A peça que resolve é a BASE: o último estado que este aparelho sincronizou com sucesso.
// Comparando cada lado com ela, sabe-se QUEM mudou o quê, sem precisar de carimbo por item:
//   - igual nos dois lados .................. nada a fazer
//   - só um lado difere da base ............. vale esse lado (o outro não mexeu)
//   - os dois diferem ........................ conflito, resolvido pelas regras abaixo
// Nas listas com `id` (questões, sessões, tópicos…) a comparação é item a item e, dentro do
// item, campo a campo. Então editar campos diferentes do mesmo item não é conflito.
//
// Regras de conflito (os dois lados mudaram a mesma coisa de jeitos diferentes):
//   - texto longo do usuário (≥ 200 caracteres): NÃO escolhe. Fica o local, e o remoto vai
//     inteiro para `conflitosSync`, que sincroniza e aparece para o usuário decidir;
//   - valor curto ou objeto atômico (estado de revisão, ficha de conteúdo): vence o lado cujo
//     snapshot é mais recente, e o caso fica registrado em `conflitosSync` como automático;
//   - apagado num lado e editado no outro: o item FICA (apagar é a ação irreversível) e o
//     caso vai para `conflitosSync`.
//
// Exclusões viajam como marcas em `_sync.apagados` ({caminho, id, em, h}, h = hash do item
// apagado), guardadas por JANELA_EXCLUSAO_DIAS. Com base, elas não são necessárias. Sem base
// (aparelho reinstalado, primeira mesclagem depois da atualização), são elas que impedem um
// item apagado de ressuscitar: o item só é apagado se ainda for IGUAL ao que foi apagado.
//
// Base mais velha que a janela: as marcas antigas já podem ter sido descartadas, então o que só
// existe neste aparelho pode ser algo que os outros apagaram. Nada é apagado; cada caso vira
// pergunta em `perguntas`.

export const JANELA_EXCLUSAO_DIAS = 180;
export const TEXTO_LONGO = 200;

// Objetos que só fazem sentido inteiros: misturar campos de dois lados produziria um estado
// que nenhum aparelho teve (ex.: o intervalo de revisão de um lado com a data do outro).
// Frente 63 (C4): `comentarioIA` (explicação da IA, formato v2 com hash) só faz sentido inteiro.
const ATOMICOS = new Set(["conteudo", "sm2", "fsrs", "estrutura", "topicoPaginas", "comentarioIA"]);
// Chaves que a mesclagem não trata como dado: `_sync` é montado à parte e `modificadoEm` é o
// carimbo do estado inteiro.
const FORA = new Set(["_sync", "modificadoEm"]);

// ---- utilidades ------------------------------------------------------------------------
const ehObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const ehColecao = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => ehObj(x) && typeof x.id === "string");

// JSON canônico (chaves ordenadas): dois objetos iguais com chaves em ordem diferente são iguais.
// Memorizado por objeto durante UMA mesclagem: a comparação desce a árvore e, sem o cache, o
// estado de ~8 MB seria serializado de novo a cada nível.
let memo = new WeakMap();
function canon(v) {
  if (v !== null && typeof v === "object") {
    const c = memo.get(v);
    if (c !== undefined) return c;
    const s = Array.isArray(v)
      ? "[" + v.map(canon).join(",") + "]"
      : "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
    memo.set(v, s);
    return s;
  }
  return v === undefined ? "null" : JSON.stringify(v);
}
const igual = (a, b) => a === b || canon(a) === canon(b);

function hash(v) {
  const s = canon(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16);
}
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const tempo = (s) => Date.parse((s && s._sync && s._sync.atualizadoEm) || s?.modificadoEm || 0) || 0;

// ---- núcleo ----------------------------------------------------------------------------
export function mesclar({ base = null, local, remoto, agora = new Date().toISOString() }) {
  if (!local) throw new Error("mesclar: falta o estado local");
  memo = new WeakMap();
  const rel = { conflitos: [], perguntas: [], orfaos: [], apagados: [] };
  if (!remoto) return { estado: clone(local), ...rel, semRemoto: true };

  const agoraMs = Date.parse(agora);
  const horizonte = agoraMs - JANELA_EXCLUSAO_DIAS * 86400000;
  const baseVelha = !!base && tempo(base) < horizonte;
  const b = baseVelha ? null : base;

  // Marcas de exclusão conhecidas (dos três lados), por caminho+id.
  const marcas = new Map();
  for (const s of [base, local, remoto]) {
    for (const m of (s && s._sync && s._sync.apagados) || []) {
      if (Date.parse(m.em) >= horizonte) marcas.set(m.caminho + "#" + m.id, m);
    }
  }

  const ctx = {
    temBase: !!b,
    baseVelha,
    agora,
    maisNovo: tempo(remoto) > tempo(local) ? "remoto" : "local",
    marcas,
    rel,
  };

  const estado = {};
  const chaves = new Set([...Object.keys(local), ...Object.keys(remoto), ...Object.keys(b || {})]);
  for (const k of chaves) {
    if (FORA.has(k) || k === "conflitosSync") continue;
    const v = valor(b ? b[k] : undefined, local[k], remoto[k], k, ctx, k);
    if (v !== undefined) estado[k] = v;
  }

  // Antes de montar o histórico: o caso «Não cai preservado» tem de entrar em `conflitosSync`.
  protegerNaoCai(estado, local, remoto, ctx);

  // Conflitos: os já registrados (coleção que sincroniza) + os desta mesclagem.
  const ant = colecao(b ? b.conflitosSync : undefined, local.conflitosSync, remoto.conflitosSync, "conflitosSync", ctx) || [];
  const novos = rel.conflitos.map((c) => ({ id: "cf-" + hash([c.caminho, c.tipo, c.local, c.remoto]), em: agora, resolvido: !!c.automatico, ...c }));
  const vistos = new Set(ant.map((c) => c.id));
  // Resolvidos (inclusive os automáticos) ficam 30 dias para consulta e depois saem.
  const limiteResolvidos = agoraMs - 30 * 86400000;
  estado.conflitosSync = [...ant, ...novos.filter((c) => !vistos.has(c.id))].filter((c) => !c.resolvido || (Date.parse(c.resolvidoEm || c.em) || 0) >= limiteResolvidos);
  if (!estado.conflitosSync.length) delete estado.conflitosSync;

  const indiceFinal = indexar(estado, "", new Map());
  rel.apagados = marcasDeExclusao(b, indiceFinal, agora);
  estado.modificadoEm = [local.modificadoEm, remoto.modificadoEm].filter(Boolean).sort().pop() || agora;
  const todasMarcas = new Map(marcas);
  for (const m of rel.apagados) todasMarcas.set(m.caminho + "#" + m.id, m);
  estado._sync = {
    ...(remoto._sync || {}),
    ...(local._sync || {}),
    atualizadoEm: [local._sync?.atualizadoEm, remoto._sync?.atualizadoEm].filter(Boolean).sort().pop() || agora,
    // Marca de item que existe no resultado (restaurado, ou recriado) sai: senão um aparelho
    // sem base o apagaria de novo.
    apagados: [...todasMarcas.values()].filter((m) => Date.parse(m.em) >= horizonte && !indiceFinal.has(m.caminho + "#" + m.id)),
  };

  rel.orfaos = acharOrfaos(estado, [b, local, remoto]);
  return { estado, ...rel };
}

// «NÃO CAI» EXPLÍCITO (v0.29). A marca `naoCai: true` num tópico é uma decisão do usuário que um
// app anterior à v0.29 não conhece. Esse app não a apaga ao editar (só mexe em peso/maisCai), mas
// pode subir um tópico montado antes de a marca existir. Do lado de cá, o tópico local não mudou
// desde a base, então a mesclagem adotaria o remoto inteiro e a marca sumiria sem aviso.
// Regra: se o snapshot remoto é de app antigo (`_sync.versao` < VERSAO_NAO_CAI: o código antigo
// sempre grava 1 e não repassa a versão do outro lado), o local tem a marca e o resultado não
// tem nível nem «mais cai», a marca é mantida e o caso é registrado. Se o aparelho antigo deu um
// NÍVEL ao tópico, vale o nível (decisão posterior) e a marca não é reposta.
export const VERSAO_NAO_CAI = 2;
function protegerNaoCai(estado, local, remoto, ctx) {
  const versaoRemota = Number(remoto && remoto._sync && remoto._sync.versao) || 1;
  if (versaoRemota >= VERSAO_NAO_CAI) return;
  const listas = (o) => [o && o.topicos, ...((o && Array.isArray(o.perfis) ? o.perfis : []).map((p) => p && p.topicos))].filter(Array.isArray);
  const marcados = new Map();
  for (const lista of listas(local)) for (const t of lista) if (t && t.naoCai === true) marcados.set(t.id, t);
  if (!marcados.size) return;
  const caminhos = [["topicos", estado.topicos], ...((Array.isArray(estado.perfis) ? estado.perfis : []).map((p, i) => ["perfis/" + (p && p.id ? p.id : i) + ".topicos", p && p.topicos]))];
  for (const [cam, lista] of caminhos) {
    if (!Array.isArray(lista)) continue;
    for (const t of lista) {
      if (!t || t.naoCai === true || !marcados.has(t.id)) continue;
      if ((t.peso || 0) > 0 || t.maisCai) continue; // o outro aparelho deu um nível: vale o nível
      t.naoCai = true;
      ctx.rel.conflitos.push({ caminho: cam + "/" + t.id + ".naoCai", tipo: "nao-cai-preservado", local: true, remoto: null, automatico: true, venceu: "local" });
    }
  }
}

// Mescla um valor qualquer. `caminho` identifica o lugar (para marcas e relatório) e `chave`
// é o nome do campo (para as regras de atômico e texto).
function valor(bv, lv, rv, caminho, ctx, chave) {
  // Lista com `id` vai SEMPRE item a item, mesmo quando um lado não mudou: é ali que as
  // exclusões viram marca. O atalho "um lado igual à base" levaria a exclusão sem deixar
  // rastro, e um terceiro aparelho sem base a ressuscitaria.
  if (!ATOMICOS.has(chave) && (ehColecao(lv) || ehColecao(rv) || ehColecao(bv)) && ehListaOuVazio(lv) && ehListaOuVazio(rv)) {
    return colecao(bv, lv, rv, caminho, ctx);
  }
  if (igual(lv, rv)) return clone(lv);
  if (ctx.temBase) {
    if (igual(lv, bv)) return clone(rv);
    if (igual(rv, bv)) return clone(lv);
  }
  // Os dois mudaram (ou não há base para saber quem mudou).
  if (!ATOMICOS.has(chave)) {
    if (ehObj(lv) && ehObj(rv)) {
      const saida = {};
      const ks = new Set([...Object.keys(lv), ...Object.keys(rv), ...Object.keys(ehObj(bv) ? bv : {})]);
      for (const k of ks) {
        const v = valor(ehObj(bv) ? bv[k] : undefined, lv[k], rv[k], caminho + "." + k, ctx, k);
        if (v !== undefined) saida[k] = v;
      }
      return saida;
    }
  }
  return conflito(lv, rv, caminho, ctx, chave);
}
const ehListaOuVazio = (v) => v === undefined || v === null || Array.isArray(v);

function conflito(lv, rv, caminho, ctx, chave) {
  // Um lado apagou o campo e o outro o tem: fica quem tem (perder dado é o erro pior).
  if (lv === undefined || lv === null) return clone(rv);
  if (rv === undefined || rv === null) return clone(lv);
  const textoLongo = typeof lv === "string" && typeof rv === "string" && Math.max(lv.length, rv.length) >= TEXTO_LONGO;
  if (textoLongo) {
    ctx.rel.conflitos.push({ caminho, tipo: "texto", local: lv, remoto: rv });
    return lv;
  }
  const vence = ctx.maisNovo === "remoto" ? rv : lv;
  // Sem base, todo campo divergente cairia aqui (é a primeira mesclagem): registrar cada um
  // inundaria a lista com o que não é conflito de verdade. Só com base o registro informa.
  if (ctx.temBase) ctx.rel.conflitos.push({ caminho, tipo: ATOMICOS.has(chave) ? "atomico" : "campo", local: lv, remoto: rv, automatico: true, venceu: ctx.maisNovo });
  return clone(vence);
}

// Lista de itens com `id`: união por id, mantendo a ordem local e acrescentando os novos do
// remoto na ordem em que lá aparecem.
function colecao(bv, lv, rv, caminho, ctx) {
  const L = new Map((lv || []).map((x) => [x.id, x]));
  const R = new Map((rv || []).map((x) => [x.id, x]));
  const B = new Map((ctx.temBase && Array.isArray(bv) ? bv : []).map((x) => [x.id, x]));
  const ordem = [...L.keys(), ...[...R.keys()].filter((id) => !L.has(id))];
  for (const id of B.keys()) if (!L.has(id) && !R.has(id)) ordem.push(id);
  const saida = [];
  for (const id of ordem) {
    const li = L.get(id), ri = R.get(id), bi = B.get(id);
    const lugar = caminho + "/" + id;
    if (li && ri) { saida.push(valor(bi, li, ri, lugar, ctx, "")); continue; }
    if (!li && !ri) continue; // apagado nos dois
    const so = li || ri;
    const ladoQueTem = li ? "local" : "remoto";
    if (bi) {
      // Estava na base e um lado apagou.
      if (igual(so, bi)) continue; // a marca sai na passada final (marcasDeExclusao)
      ctx.rel.conflitos.push({ caminho: lugar, tipo: "apagado-e-editado", local: li || null, remoto: ri || null });
      saida.push(clone(so));
      continue;
    }
    // Não estava na base: criado (ou restaurado de um backup) num lado. Só SEM base ele pode
    // ser, em vez disso, algo que o outro lado apagou — e aí a marca de exclusão decide. Com
    // base, a marca não vale: a base já diz que o item não existia, então quem o tem o criou.
    const m = ctx.temBase ? null : ctx.marcas.get(caminho + "#" + id);
    if (m) {
      if (m.h === hash(so)) continue; // é exatamente o que foi apagado: não ressuscita
      ctx.rel.conflitos.push({ caminho: lugar, tipo: "apagado-e-editado", local: li || null, remoto: ri || null });
      saida.push(clone(so));
      continue;
    }
    if (ctx.baseVelha && ladoQueTem === "local") ctx.rel.perguntas.push({ caminho: lugar, tipo: "talvez-apagado", item: clone(so) });
    saida.push(clone(so));
  }
  return saida;
}

// Toda lista com `id`, em qualquer profundidade, indexada por "caminho#id". O formato do
// caminho é o mesmo que `valor`/`colecao` montam: chave do topo, ".campo" dentro de objeto e
// "/id" dentro de lista.
function indexar(o, caminho, mapa) {
  if (!ehObj(o)) return mapa;
  for (const [k, v] of Object.entries(o)) {
    if (!caminho && (FORA.has(k) || k === "conflitosSync")) continue;
    if (ATOMICOS.has(k)) continue; // atômico: o que tem dentro não é item com vida própria
    const c = caminho ? caminho + "." + k : k;
    if (ehColecao(v)) for (const x of v) { mapa.set(c + "#" + x.id, x); indexar(x, c + "/" + x.id, mapa); }
    else if (ehObj(v)) indexar(v, c, mapa);
  }
  return mapa;
}

// Marcas de exclusão = o que estava na base e não está no resultado. Calculadas no fim, e não
// durante a descida, porque um atalho ("este perfil não mudou do lado de lá") devolve a
// subárvore inteira sem visitar as listas, e a exclusão de dentro dela passaria sem marca.
function marcasDeExclusao(base, depois, agora) {
  if (!base) return [];
  const antes = indexar(base, "", new Map());
  const marcas = [];
  for (const [chave, item] of antes) {
    if (depois.has(chave)) continue;
    const i = chave.lastIndexOf("#");
    marcas.push({ caminho: chave.slice(0, i), id: chave.slice(i + 1), em: agora, h: hash(item) });
  }
  return marcas;
}

// Referência a um item que existia (base ou um dos lados) e não existe mais no resultado.
// Não apaga nada: só relata, para a fila "a confirmar".
function acharOrfaos(estado, lados) {
  const ids = (s) => {
    const set = new Set();
    const varrer = (o) => {
      if (!ehObj(o)) return;
      for (const [k, v] of Object.entries(o)) if (k !== "perfis" && ehColecao(v)) v.forEach((x) => set.add(x.id));
      if (Array.isArray(o.perfis)) o.perfis.forEach((p) => { set.add(p.id); varrer(p); });
    };
    varrer(s);
    return set;
  };
  const agoraIds = ids(estado);
  const jaExistiram = new Set();
  for (const s of lados) if (s) for (const id of ids(s)) if (!agoraIds.has(id)) jaExistiram.add(id);
  if (!jaExistiram.size) return [];
  const orfaos = [];
  const varrer = (o, caminho) => {
    if (!ehObj(o)) return;
    for (const [k, v] of Object.entries(o)) {
      if (k === "perfis" && Array.isArray(v)) { v.forEach((p) => varrer(p, "perfis/" + p.id)); continue; }
      if (!ehColecao(v)) continue;
      for (const item of v) {
        for (const [campo, ref] of Object.entries(item)) {
          if (!/Ids?$/.test(campo)) continue;
          for (const r of Array.isArray(ref) ? ref : [ref]) {
            if (typeof r === "string" && jaExistiram.has(r)) orfaos.push({ caminho: (caminho ? caminho + "/" : "") + k + "/" + item.id, campo, ref: r });
          }
        }
      }
    }
  };
  varrer(estado, "");
  return orfaos;
}

// ---- auxiliares para o ciclo de sync -----------------------------------------------------

// Mesmo CONTEÚDO, ignorando o carimbo do estado e os metadados de sync (quem salvou, quando).
// É o que decide se um lado precisa receber o resultado da mesclagem.
export function mesmoConteudo(a, b) {
  const sem = (s) => {
    if (!ehObj(s)) return s;
    const o = {};
    for (const k of Object.keys(s)) if (!FORA.has(k)) o[k] = s[k];
    return o;
  };
  return canon(sem(a)) === canon(sem(b));
}

// Marcas de exclusão que `a` tem e `b` não. Uma exclusão nova precisa subir mesmo quando o
// conteúdo já bate, senão o aparelho sem base nunca fica sabendo dela.
export function marcasNovas(a, b) {
  const tem = new Set(((b && b._sync && b._sync.apagados) || []).map((m) => m.caminho + "#" + m.id));
  return ((a && a._sync && a._sync.apagados) || []).filter((m) => !tem.has(m.caminho + "#" + m.id));
}

// Lê e grava um valor pelo caminho que a mesclagem registra ("perfis/p1.resumos/r1.html"):
// ".chave" desce em objeto, "/id" escolhe o item de uma lista pelo id. Usado para resolver um
// conflito com a outra versão. Devolve false se o caminho não existir mais.
function passos(caminho) {
  const out = [];
  const re = /([^./]+)|\.([^./]+)|\/([^./]+)/g;
  let m;
  let primeiro = true;
  while ((m = re.exec(caminho))) {
    if (primeiro) { out.push({ chave: m[1] || m[2] || m[3] }); primeiro = false; continue; }
    if (m[2] !== undefined) out.push({ chave: m[2] });
    else if (m[3] !== undefined) out.push({ id: m[3] });
    else out.push({ chave: m[1] });
  }
  return out;
}
export function aplicarNoCaminho(estado, caminho, valor) {
  const ps = passos(caminho);
  let alvo = estado;
  for (let i = 0; i < ps.length - 1; i++) {
    const p = ps[i];
    alvo = p.id !== undefined ? (Array.isArray(alvo) ? alvo.find((x) => x && x.id === p.id) : undefined) : alvo ? alvo[p.chave] : undefined;
    if (alvo === undefined || alvo === null) return false;
  }
  const ult = ps[ps.length - 1];
  if (ult.id !== undefined) {
    if (!Array.isArray(alvo)) return false;
    const i = alvo.findIndex((x) => x && x.id === ult.id);
    if (valor === null || valor === undefined) { if (i >= 0) alvo.splice(i, 1); return true; }
    if (i >= 0) alvo[i] = clone(valor); else alvo.push(clone(valor));
    return true;
  }
  if (!ehObj(alvo)) return false;
  alvo[ult.chave] = clone(valor);
  return true;
}

// O valor que está em uso hoje e a outra versão, de um conflito registrado. O registro descreve
// o RESULTADO da mesclagem, então vale igual em qualquer aparelho que o veja.
export function versoesDoConflito(c) {
  if (c.tipo === "apagado-e-editado") return { mantida: c.local || c.remoto, outra: null };
  if (c.tipo === "texto") return { mantida: c.local, outra: c.remoto };
  return c.venceu === "remoto" ? { mantida: c.remoto, outra: c.local } : { mantida: c.local, outra: c.remoto };
}

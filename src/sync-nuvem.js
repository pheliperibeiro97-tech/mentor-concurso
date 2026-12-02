// Sincronização NA NUVEM por senha — funciona em QUALQUER navegador (celular incluso) e no
// app desktop. Complementa o sync.js "traga sua nuvem" (arquivo/Drive, só desktop): aqui os
// dados vão para um "cofrinho" que o usuário hospeda de graça (Cloudflare Worker + KV/R2),
// cifrados de ponta a ponta por uma SENHA que só ele conhece.
//
// GARANTIAS:
//  • Ponta a ponta: o snapshot é cifrado com AES-GCM 256, chave derivada da senha (PBKDF2).
//    O host (Cloudflare) guarda só bytes cifrados; nem nós nem o Cloudflare leem nada.
//  • O "endereço" do cofre é um HASH da senha (SHA-256) — ninguém descobre a senha a partir
//    dele, e senhas diferentes = cofres diferentes.
//  • Reusa o MOTOR do sync.js: mesmo snapshot (sem PDFs), mesma decisão "o mais recente vence"
//    e a MESMA guarda anti-perda (não deixa uma máquina vazia apagar a nuvem cheia).
//
// A senha fica salva LOCALMENTE (config.syncNuvem) para "digitar uma vez por aparelho" — ela
// é removida do snapshot antes de cifrar (montarSnapshotSync apaga config.syncNuvem).

import { store } from "./store.js";
import {
  montarSnapshotSync,
  aplicarRemoto,
  fichaConteudo,
  fatiaConteudo,
  materiaisComConteudo,
  peso,
  pesoTexto,
  dispositivoId,
  guardarBackupConflito,
  guardarCopiaObrigatoria,
  montarCopiaProtegida,
  lerBackupConflito,
  cicloSync,
  FORMATO_SYNC,
} from "./sync.js";
import { getBlob, setBlob, delBlob } from "./persistence.js";
import { mesclar, mesmoConteudo } from "./mesclagem.js";
import * as transc from "./transcricao.js";

// ---- BASE da mesclagem ------------------------------------------------------
// O último estado que ESTE aparelho e a nuvem tinham em comum. É o ancestral da mesclagem em
// 3 vias (src/mesclagem.js): comparando cada lado com ela se sabe quem mudou o quê.
// Mora fora do estado (blob local, nunca sincroniza) e é amarrada ao cofre: trocar de senha
// troca de cofre, e a base de outro cofre não serve de ancestral.
//
// REGRA: a base só avança quando os DOIS lados ficaram iguais ao resultado. Se ela avançasse
// com o aparelho ainda sem as mudanças da nuvem, a mesclagem seguinte leria "este aparelho
// apagou tudo isso" — a perda que esta mesclagem existe para impedir.
const CHAVE_BASE = "sync:base";
async function lerBase(id) {
  try {
    const b = await getBlob(CHAVE_BASE);
    return b && b.cofre === id.slice(0, 16) && b.snap ? b.snap : null;
  } catch (_) { return null; }
}
async function salvarBase(id, snap) {
  try { await setBlob(CHAVE_BASE, { cofre: id.slice(0, 16), em: new Date().toISOString(), snap }); } catch (_) {}
}


// Endpoint do cofre — Cloudflare Pages Function publicada JUNTO com o app. Na web é a mesma
// origem; no desktop (Tauri) usa esta URL absoluta. Pode ser sobrescrito por
// config.syncNuvem.endpoint (campo avançado).
const ENDPOINT_PADRAO = "https://mentor-concurso.pages.dev";

const PBKDF2_ITER = 210000; // OWASP 2023 p/ PBKDF2-HMAC-SHA256
// v1 = JSON cifrado direto (formato original, ainda LIDO). v2 = JSON + gzip + cifra.
// v3 = mesmo formato de cifra do v2 (gzip + AES-GCM), mas o snapshot NÃO leva mais o
// conteúdo dos materiais: páginas e figuras viajam em objetos próprios. Subir a versão é o
// que protege o aparelho desatualizado — `decifrar` recusa envelope de versão desconhecida
// com "atualize o Mentor neste aparelho" em vez de aplicar um esqueleto por cima da
// biblioteca cheia. O v1 e o v2 continuam sendo LIDOS (cofre antigo migra na 1ª subida).
const ENVELOPE_VER = 3;
// v4 = PONTEIRO (Onda 4): o endereço antigo (hash da senha) guarda só `{ _movido: { para } }`,
// cifrado com a mesma senha. Mesma cifra do v3; a versão própria existe para o app ANTERIOR
// recusá-lo com "atualize o Mentor" em vez de lê-lo como um estudo vazio.
const ENVELOPE_PONTEIRO = 4;

// ---- Ambiente --------------------------------------------------------------
// Precisa de Web Crypto (subtle) + fetch. Presente em todo navegador moderno e no WebView2.
export function suportaSyncNuvem() {
  return (
    typeof window !== "undefined" &&
    !!(window.crypto && window.crypto.subtle) &&
    typeof fetch === "function"
  );
}

// ---- utilitários de bytes/base64 -------------------------------------------
const enc = new TextEncoder();
const dec = new TextDecoder();
function bufB64(buf) {
  const b = new Uint8Array(buf);
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH));
  return btoa(s);
}
function b64Buf(b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function b64url(b64) {
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---- cripto ----------------------------------------------------------------
async function sha256b64url(txt) {
  const h = await crypto.subtle.digest("SHA-256", enc.encode(txt));
  return b64url(bufB64(h));
}
// Endereço do cofre = hash da senha com um "tempero" fixo do app (namespacing).
// ⚠️ Por que o id do cofre NÃO virou um PBKDF2 de alto custo (auditoria AUD-06, 03/09/2026).
//
// O achado é correto: o id é um SHA-256 simples da senha, enquanto a CIFRA usa PBKDF2 com 210
// mil iterações. Ou seja, o localizador não tem fator de trabalho e a chave tem.
//
// Mas a conta muda quando se olha o que o atacante precisa fazer. Não existe oráculo offline: o
// id sozinho não prova nada, ele precisa PERGUNTAR ao servidor se aquele cofre existe. O ataque
// é limitado pela rede, não pela CPU — então o que o encarece é limite de requisição no
// servidor e uma senha que não se adivinha, não um fator de trabalho no hash.
//
// E mudar a derivação custaria caro no lugar errado: o id é o caminho do envelope E dos ~495
// objetos de conteúdo (`/v1/cofre/:id/p/:doc`, ~48 MB). Escrever nos dois ids durante a
// migração duplicaria isso; escrever só no novo faria o aparelho ainda na versão antiga
// continuar gravando no id velho, e as duas versões divergiriam em silêncio — exatamente a
// classe de defeito que esta onda existe para eliminar.
//
// A defesa foi para onde ela de fato resolve: SENHA FORTE (abaixo) e `If-Match` no servidor.
// O limite de requisição por IP continua em aberto: precisa de um binding no Cloudflare que
// não dá para provisionar com segurança daqui. Está registrado como pendência.
export async function cofreId(frase) {
  return sha256b64url("mentor-concurso|cofre|v1|" + frase);
}

// ---- ENDEREÇO INDEPENDENTE DA SENHA (Onda 4, 29/11/2026) --------------------
// O endereço acima é o hash da senha: quem tentasse senhas comuns contra o servidor achava o
// cofre (A5 da auditoria). O cofre passa a morar num id ALEATÓRIO (`config.syncNuvem.cofreId`,
// guardado como segredo). O endereço antigo vira um PONTEIRO cifrado para o novo e fica só de
// leitura no servidor; é por ele que um aparelho que só sabe a senha encontra o cofre.
//
// Migração (uma vez, pelo primeiro aparelho atualizado que sincronizar):
//   1. copia cada conteúdo de material e o envelope principal, COMO ESTÃO (sem decifrar), para
//      o id novo, criando com `If-None-Match: *`;
//   2. grava o ponteiro no endereço antigo com `If-Match` da versão lida. Se outro aparelho
//      gravou no meio, a troca não acontece: o id novo é apagado e tudo segue no antigo;
//   3. só então adota o id novo (e leva a base da mesclagem junto) e apaga o conteúdo do antigo.
// Nada é apagado antes de o novo estar inteiro e o ponteiro gravado.
export function novoIdCofre() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return bufB64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function idEmUso(frase) {
  const sy = estadoSyncNuvem();
  return sy.cofreId ? Promise.resolve(sy.cofreId) : cofreId(frase);
}
async function copiarBase(de, para) {
  try {
    const b = await getBlob(CHAVE_BASE);
    if (b && b.cofre === de.slice(0, 16)) await setBlob(CHAVE_BASE, { ...b, cofre: para.slice(0, 16) });
  } catch (_) {}
}
// Materiais com conteúdo no cofre, segundo o snapshot (fichas `conteudo`).
function docsComConteudo(snap) {
  const ids = new Set();
  const ver = (o) => { for (const d of (o && o.documentos) || []) if (d && d.id && d.conteudo && (d.conteudo.n || 0) > 0) ids.add(d.id); };
  ver(snap);
  for (const p of (snap && snap.perfis) || []) ver(p);
  return [...ids];
}
async function cifrarPonteiro(frase, para) {
  const pont = await cifrar(frase, { _movido: { para, em: new Date().toISOString() } });
  if (pont.v !== ENVELOPE_VER) throw new Error("sem compressão: ponteiro não pode ser gravado");
  return { ...pont, v: ENVELOPE_PONTEIRO };
}
async function gravarPonteiro(legado, env, precondicao) {
  return fetch(urlCofre(legado), {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Mentor-Formato": String(FORMATO_SYNC), "X-Mentor-Movido": "1", ...precondicao },
    body: JSON.stringify(env),
  });
}
// ---- CÓDIGO DE PAREAMENTO (Onda 4) ------------------------------------------
// O código é o endereço aleatório do cofre, com um prefixo. Junto da senha, leva um aparelho
// novo direto ao cofre, sem passar pelo endereço antigo — é o que permite fechá-lo.
const PREFIXO_CODIGO = "MC1-";
export function codigoDoCofre() {
  const id = estadoSyncNuvem().cofreId;
  return id ? PREFIXO_CODIGO + id : "";
}
export function lerCodigoCofre(txt) {
  const t = String(txt || "").trim().replace(/\s+/g, "");
  if (!t) return null;
  const id = t.toUpperCase().startsWith(PREFIXO_CODIGO) ? t.slice(PREFIXO_CODIGO.length) : t;
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(id)) {
    const e = new Error("Código do cofre inválido. Copie-o de novo em Configurações › Sincronização, no aparelho que já está conectado.");
    e.code = "CODIGO_INVALIDO";
    throw e;
  }
  return id;
}

// Abre o cofre de uma senha seguindo o ponteiro. Devolve { id, env, legado }.
// Com `codigo`, vai direto ao endereço novo (o antigo pode já estar fechado).
async function abrirCofrePorSenha(frase, codigo) {
  if (codigo) {
    const id = lerCodigoCofre(codigo);
    const env = await baixarEnvelope(id);
    if (!env) {
      const e = new Error("Não encontrei cofre com esse código. Confira o código e o endereço do servidor.");
      e.code = "COFRE_VAZIO";
      throw e;
    }
    return { id, env, legado: await cofreId(frase) };
  }
  const legado = await cofreId(frase);
  const env = await baixarEnvelope(legado);
  if (env && env.v === ENVELOPE_PONTEIRO) {
    const p = await decifrar(frase, env); // valida a senha
    const para = p && p._movido && p._movido.para;
    if (!para) throw new Error("Ponteiro do cofre inválido.");
    return { id: para, env: await baixarEnvelope(para), legado };
  }
  return { id: legado, env, legado };
}
async function apagarCofreInteiro(id, docs) {
  for (const docId of docs) { try { await fetch(urlConteudo(id, docId), { method: "DELETE" }); } catch (_) {} }
  try {
    const r = await fetch(urlCofre(id), { method: "GET", headers: { Accept: "application/json" } });
    const etag = r.ok && r.headers.get("ETag");
    if (etag) await fetch(urlCofre(id), { method: "DELETE", headers: { "If-Match": etag } });
  } catch (_) {}
}
// Garante que este aparelho use o endereço aleatório, migrando se preciso. Devolve o id.
async function garantirEnderecoAleatorio(frase) {
  const sy = estadoSyncNuvem();
  if (sy.cofreId) return sy.cofreId;
  const legado = await cofreId(frase);
  const envLeg = await baixarEnvelope(legado);
  const etagLeg = etagLido;
  if (!envLeg && sy.ultimaSync) {
    // Este aparelho JÁ sincronizou com um cofre e agora não o acha (endereço antigo fechado, sem
    // `cofreId`). Criar aqui faria um cofre novo e vazio em silêncio, longe do de verdade.
    const e = new Error("Não encontrei o cofre deste aparelho. Desconecte e conecte de novo com a senha e o código do cofre.");
    e.code = "COFRE_SUMIU";
    throw e;
  }
  if (!envLeg) {
    // Não existe cofre: o novo já nasce no endereço aleatório, e o endereço da senha recebe só o
    // ponteiro (é por ele que o 2º aparelho, que só sabe a senha, encontra o cofre). Se outro
    // aparelho criou ao mesmo tempo (412), a próxima volta segue o ponteiro dele.
    const novo = novoIdCofre();
    try {
      const r = await gravarPonteiro(legado, await cifrarPonteiro(frase, novo), { "If-None-Match": "*" });
      if (!r.ok) { etagLido = null; return null; }
    } catch (_) { etagLido = null; return null; }
    marcar({ cofreId: novo, cofre: novo.slice(0, 8) });
    etagLido = null;
    return novo;
  }
  if (envLeg.v === ENVELOPE_PONTEIRO) {
    const p = await decifrar(frase, envLeg);
    const para = p && p._movido && p._movido.para;
    if (!para) throw new Error("Ponteiro do cofre inválido.");
    await copiarBase(legado, para);
    marcar({ cofreId: para, cofre: para.slice(0, 8) });
    etagLido = null;
    return para;
  }
  if (envLeg.v !== ENVELOPE_VER) return legado; // cofre v1/v2: a 1ª subida o leva ao v3; migra depois
  // Tentativa que falhou há pouco (orçamento diário do servidor, rede): espera 6 h. Sem isto,
  // cada ciclo (a cada 3 min) recopiaria a biblioteca inteira e seria desfeito de novo.
  if (sy.migracaoAdiadaAte && Date.now() < Date.parse(sy.migracaoAdiadaAte)) return legado;
  const remoto = await decifrar(frase, envLeg);
  const docs = docsComConteudo(remoto);
  const novo = novoIdCofre();
  marcar({ migrandoEndereco: { feitos: 0, total: docs.length } });
  try {
    let feitos = 0;
    for (const docId of docs) {
      const e = await baixarConteudo(legado, docId);
      if (e) await subirConteudo(novo, docId, e);
      if (++feitos % 25 === 0) marcar({ migrandoEndereco: { feitos, total: docs.length } });
    }
    etagLido = null;
    await subirEnvelope(novo, envLeg); // cria (If-None-Match: *), cópia exata do principal
    const r = await gravarPonteiro(legado, await cifrarPonteiro(frase, novo), { "If-Match": etagLeg || "" });
    if (!r.ok) throw Object.assign(new Error(`ponteiro: HTTP ${r.status}`), { code: r.status === 412 ? "CONFLITO" : "PONTEIRO" });
  } catch (e) {
    // O antigo continua intacto (o ponteiro não foi gravado): desfaz o novo e segue no antigo.
    await apagarCofreInteiro(novo, docs);
    etagLido = null;
    marcar({ migrandoEndereco: null, migracaoAdiadaAte: new Date(Date.now() + 6 * 3600 * 1000).toISOString() });
    console.warn("[cofre] mudança de endereço adiada:", e && e.message);
    return null;
  }
  await copiarBase(legado, novo);
  marcar({ cofreId: novo, cofre: novo.slice(0, 8), enderecoMovidoEm: new Date().toISOString(), migrandoEndereco: null, migracaoAdiadaAte: undefined });
  // O conteúdo no endereço antigo não é mais lido por ninguém (o ponteiro leva ao novo).
  for (const docId of docs) { try { await fetch(urlConteudo(legado, docId), { method: "DELETE" }); } catch (_) {} }
  etagLido = null;
  return novo;
}
async function derivarChave(frase, saltBytes) {
  const base = await crypto.subtle.importKey("raw", enc.encode(frase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: saltBytes, iterations: PBKDF2_ITER, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
// ---- compressão ------------------------------------------------------------
// O estado é JSON de texto jurídico, altamente redundante: medido, o snapshot real encolhe
// ~4x com gzip. Como o cofre tem teto duro de 24 MB (o Worker devolve 413 acima disso) e o
// corpo ainda vira base64 (+33%), comprimir é o que decide se a biblioteca de materiais
// cabe. `CompressionStream` é nativo no Chromium/WebView2 e nos Workers.
const temCompressao = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
async function gzip(bytes) {
  const fluxo = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}
async function gunzip(bytes) {
  const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

// Cifra um objeto → envelope { v, salt, iv, ct } (tudo base64). salt/iv são públicos (padrão).
// v=2 comprime o JSON antes de cifrar; v=1 (formato antigo) continua sendo LIDO.
async function cifrar(frase, obj) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chave = await derivarChave(frase, salt);
  const cru = enc.encode(JSON.stringify(obj));
  const comprime = temCompressao;
  const dados = comprime ? await gzip(cru) : cru;
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, dados);
  return { v: comprime ? ENVELOPE_VER : 1, salt: bufB64(salt), iv: bufB64(iv), ct: bufB64(ct) };
}
// Decifra o envelope → objeto. Lança se a senha estiver errada (GCM falha a autenticação).
async function decifrar(frase, env) {
  if (!env || !env.salt || !env.iv || !env.ct) throw new Error("Cofre em formato desconhecido.");
  if (env.v !== 1 && env.v !== 2 && env.v !== ENVELOPE_VER && env.v !== ENVELOPE_PONTEIRO) {
    // Antes isto era um "formato desconhecido" seco. Um cofre gravado por uma versão mais
    // nova é o caso real, e o que resolve é atualizar ESTE aparelho — vale dizer isso.
    const e = new Error("Este cofre foi gravado por uma versão mais nova do app. Atualize o Mentor neste aparelho para sincronizar.");
    e.code = "VERSAO_NOVA";
    throw e;
  }
  const chave = await derivarChave(frase, b64Buf(env.salt));
  let plano;
  try {
    plano = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64Buf(env.iv) }, chave, b64Buf(env.ct));
  } catch (_) {
    const e = new Error("Senha incorreta para este cofre (ou dados corrompidos).");
    e.code = "SENHA_ERRADA";
    throw e;
  }
  const bytes = env.v >= 2 ? await gunzip(new Uint8Array(plano)) : new Uint8Array(plano);
  return JSON.parse(dec.decode(bytes));
}

// ---- transporte (HTTP contra o Worker) -------------------------------------
function endpointBase() {
  const sy = (store.get().config && store.get().config.syncNuvem) || {};
  return (sy.endpoint || ENDPOINT_PADRAO || "").replace(/\/+$/, "");
}
function urlCofre(id) {
  const base = endpointBase();
  if (!base) { const e = new Error("Endereço do cofre não configurado."); e.code = "SEM_ENDPOINT"; throw e; }
  return `${base}/v1/cofre/${encodeURIComponent(id)}`;
}
// GET → envelope (ou null se o cofre ainda não existe).
// Versão do cofre que ESTE aparelho leu por último. Vai no `If-Match` da subida seguinte, para
// o servidor recusar a gravação quando outro aparelho tiver subido no meio do caminho.
// Vive na memória: se o app reiniciar, a próxima subida é incondicional, que é o comportamento
// de sempre. A guarda serve para a janela em que dois aparelhos estão ativos juntos.
let etagLido = null;

async function baixarEnvelope(id) {
  const resp = await fetch(urlCofre(id), { method: "GET", headers: { Accept: "application/json" } });
  if (resp.status === 404) { etagLido = null; return null; }
  if (!resp.ok) throw new Error(`Cofre: HTTP ${resp.status} ao baixar.`);
  etagLido = resp.headers.get("ETag");
  const txt = (await resp.text()).trim();
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (_) { return null; }
}
async function subirEnvelope(id, env) {
  const resp = await fetch(urlCofre(id), {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      // Declara o formato: o servidor recusa gravação de app ANTIGO num cofre que já está no
      // formato novo (o app antigo aplicaria "o mais recente vence" e desfaria a mesclagem).
      "X-Mentor-Formato": String(FORMATO_SYNC),
      // Leu um cofre: grava só se ele não mudou. Não leu (cofre novo): grava só se continuar
      // não existindo — dois aparelhos criando ao mesmo tempo não se sobrescrevem.
      ...(etagLido ? { "If-Match": etagLido } : { "If-None-Match": "*" }),
    },
    body: JSON.stringify(env),
  });
  // 412: outro aparelho gravou depois da nossa leitura. Não insistir — quem chamou precisa
  // baixar de novo e reconciliar, que é o caminho normal do newest-wins. Antes disso, a nossa
  // versão simplesmente apagava a do outro.
  if (resp.status === 412) {
    etagLido = null; // a próxima tentativa recomeça pela leitura
    // A mensagem não promete repetir agora: quem repete é a próxima sincronização automática
    // (ao voltar o foco, ao alterar algo, ao sair), e ela começa baixando, então reconcilia.
    // Nada se perde nesta recusa: o que estava para subir continua aqui.
    const e = new Error("Outro aparelho sincronizou primeiro. Nada foi perdido: a próxima sincronização traz o que mudou lá antes de enviar o daqui.");
    e.code = "CONFLITO";
    throw e;
  }
  if (!resp.ok) throw new Error(`Cofre: HTTP ${resp.status} ao enviar.`);
  // A gravação virou a versão corrente; o ETag antigo não vale mais. Sem limpar, a subida
  // seguinte usaria um ETag vencido e tomaria 412 sozinha.
  etagLido = resp.headers.get("ETag") || null;
}

// ---- conteúdo por material (v3) --------------------------------------------
// Um objeto por material, ao lado do cofre: `/v1/cofre/:id/p/:docId`. Ver o cabeçalho de
// `functions/v1/cofre/[id]/p/[doc].js` para o porquê.
function urlConteudo(id, docId) {
  return `${urlCofre(id)}/p/${encodeURIComponent(docId)}`;
}
async function baixarConteudo(id, docId) {
  const resp = await fetch(urlConteudo(id, docId), { method: "GET", headers: { Accept: "application/json" } });
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`Cofre: HTTP ${resp.status} ao baixar o material.`);
  const txt = (await resp.text()).trim();
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (_) { return null; }
}
async function subirConteudo(id, docId, env) {
  const resp = await fetch(urlConteudo(id, docId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(env),
  });
  if (!resp.ok) throw new Error(`Cofre: HTTP ${resp.status} ao enviar o material.`);
}

// Sobe o conteúdo de todo material cujo hash mudou em relação ao que o cofre já tem.
// O remoto anterior é a fonte da comparação: se ele não existe (cofre novo ou vindo do
// formato v2), sobe tudo — uma vez só.
async function subirConteudosAlterados(id, frase, localSnap, remotoAnterior, state, mesclado = null) {
  // Com mesclagem, só sobe o conteúdo que o RESULTADO escolheu daqui: se a mesclagem ficou com
  // a versão de outro aparelho para um material, reenviar a daqui a desfaria.
  const escolhido = new Map();
  const colherEscolha = (o) => { for (const d of (o && o.documentos) || []) if (d && d.conteudo && d.conteudo.hash) escolhido.set(d.id, d.conteudo.hash); };
  if (mesclado) { colherEscolha(mesclado); (mesclado.perfis || []).forEach(colherEscolha); }
  const fichasRemotas = new Map();
  const colher = (o) => {
    for (const d of (o && o.documentos) || []) {
      if (d && d.conteudo && d.conteudo.hash) fichasRemotas.set(d.id, d.conteudo.hash);
    }
  };
  if (remotoAnterior) { colher(remotoAnterior); (remotoAnterior.perfis || []).forEach(colher); }

  const fila = [];
  let preservados = 0;
  for (const d of materiaisComConteudo(state)) {
    const ficha = fichaConteudo(d);
    if (fichasRemotas.get(d.id) === ficha.hash) continue; // já está lá, idêntico
    if (mesclado && escolhido.has(d.id) && escolhido.get(d.id) !== ficha.hash) continue; // a mesclagem ficou com a de lá
    // O conteúdo deste material veio do cofre e não foi alterado AQUI (o hash ainda é o que
    // baixamos)? Então uma diferença em relação ao remoto significa que OUTRO aparelho o
    // alterou depois — e reenviar seria devolver a versão velha por cima da nova. O iPad que
    // abriu uma aula para ler não pode desfazer a figura que o desktop acabou de descrever.
    if (d.conteudo && d.conteudo.baixadoHash && d.conteudo.baixadoHash === ficha.hash) { preservados++; continue; }
    fila.push(d);
  }
  if (!fila.length) return { enviados: 0, preservados, falhas: [], total: 0 };

  // A PRIMEIRA subida no formato novo é a pesada: 495 materiais de uma vez. Em série, com
  // ~0,4 s por envio, seriam minutos de app parado sem dizer nada. Daí as três coisas abaixo:
  //  • quatro envios simultâneos (o gargalo é latência, não CPU);
  //  • progresso em `config.syncNuvem.subindoConteudo`, que a tela mostra;
  //  • falha de UM material não derruba a sincronização inteira — ele fica para a próxima,
  //    porque o esqueleto só é publicado depois e o hash dele continua diferente do remoto.
  let enviados = 0;
  const falhas = [];
  // Throttle: `marcar` grava o estado e acorda a interface. A cada material seriam ~500
  // gravações e re-renderizações durante a migração — travaria a tela justamente na hora em
  // que ela deveria informar. Uma atualização por segundo (e sempre a primeira e a última).
  let ultimoAviso = 0;
  const marcarProgresso = (forcar) => {
    const feitos = enviados + falhas.length;
    const agora = Date.now();
    if (!forcar && feitos && agora - ultimoAviso < 1000) return;
    ultimoAviso = agora;
    marcar({ subindoConteudo: { feitos, total: fila.length } });
  };
  marcarProgresso(true);
  const PARALELO = 4;
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < fila.length) {
      const d = fila[proximo++];
      try {
        await subirConteudo(id, d.id, await cifrar(frase, fatiaConteudo(d)));
        enviados++;
      } catch (e) {
        // 413 = material acima do teto por objeto; o resto é rede. Nos dois casos, seguir.
        falhas.push({ id: d.id, titulo: d.titulo, erro: e.message });
      }
      marcarProgresso();
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALELO, fila.length) }, trabalhador));
  marcar({ subindoConteudo: null });
  return { enviados, preservados, falhas, total: fila.length };
}

// ---- transcrição das aulas (Onda 8) -----------------------------------------
// Só o TEXTO sincroniza (decisão do usuário, 29/11/2026): o áudio fica no aparelho que gravou.
// Mesmo desenho do conteúdo de material: um objeto cifrado por gravação, `t_<gravação>`, ao
// lado do cofre. A assinatura da transcrição vai no estado (`g.transcricao.hash`); sobe quem tem
// o texto com a assinatura que o resultado da mesclagem escolheu, e só se o cofre ainda não tem
// essa versão. Quem não tem busca sob demanda (transcricao.carregarTranscricao).
const idTranscricao = (gravId) => "t_" + gravId;
function gravacoesDe(snap) {
  const out = [];
  const colher = (o) => { for (const g of (o && o.gravacoes) || []) if (g && g.id && g.transcricao && g.transcricao.hash) out.push(g); };
  colher(snap);
  for (const pf of (snap && snap.perfis) || []) colher(pf);
  return out;
}
async function subirTranscricoesAlteradas(id, frase, remotoAnterior, mesclado) {
  const noCofre = new Map(gravacoesDe(remotoAnterior).map((g) => [g.id, g.transcricao.hash]));
  const falhas = [];
  let enviadas = 0;
  for (const g of gravacoesDe(mesclado)) {
    if (noCofre.get(g.id) === g.transcricao.hash) continue; // o cofre já tem esta versão
    await transc.carregarTranscricao(g.id); // a cópia DESTE aparelho (sem buscar no cofre)
    const dados = transc.transcricaoEmMemoria(g.id);
    if (!dados || transc.assinatura(dados) !== g.transcricao.hash) continue; // quem tem a versão escolhida é outro aparelho
    try {
      await subirConteudo(id, idTranscricao(g.id), await cifrar(frase, { v: dados.v || 1, blocos: dados.blocos }));
      enviadas++;
    } catch (e) {
      falhas.push({ id: g.id, titulo: g.titulo, erro: e.message });
    }
  }
  // O esqueleto sobe mesmo com falha (como no material), já com a assinatura nova: sem esta
  // fila, o cofre "pareceria" ter a versão e o texto nunca subiria. Drenada a cada sincronização.
  if (falhas.length) {
    const fila = new Set(estadoSyncNuvem().transPendentes || []);
    falhas.forEach((f) => fila.add(f.id));
    marcar({ transPendentes: [...fila].slice(-500) });
  }
  return { enviadas, falhas };
}
async function drenarTranscricoesPendentes(id, frase) {
  const fila = estadoSyncNuvem().transPendentes || [];
  if (!fila.length) return 0;
  const porId = new Map(gravacoesDe(store.get()).map((g) => [g.id, g]));
  const restam = [];
  let enviadas = 0;
  for (const gid of fila) {
    const g = porId.get(gid);
    if (!g) continue; // gravação apagada: nada a subir
    await transc.carregarTranscricao(gid);
    const dados = transc.transcricaoEmMemoria(gid);
    if (!dados || transc.assinatura(dados) !== g.transcricao.hash) continue; // a versão do estado não é a daqui
    try {
      await subirConteudo(id, idTranscricao(gid), await cifrar(frase, { v: dados.v || 1, blocos: dados.blocos }));
      enviadas++;
    } catch (_) {
      restam.push(gid);
    }
  }
  marcar({ transPendentes: restam });
  return enviadas;
}
// Busca no cofre o texto de UMA gravação (o aparelho cuja cópia não bate com o estado).
transc.usarRemoto(async (gravId) => {
  const frase = fraseAtual();
  if (!frase) return null;
  const id = await idEmUso(frase);
  const env = await baixarConteudo(id, idTranscricao(gravId));
  if (!env) return null;
  const v = await decifrar(frase, env);
  return v && v.blocos ? v : null;
});

// Apaga o pacote de conteúdo de um material excluído. Best-effort: falha de rede aqui não
// pode impedir o usuário de apagar um material no app.
export async function apagarConteudoMaterial(docId) {
  try {
    const frase = fraseAtual();
    if (!frase) return { ok: false };
    const id = await idEmUso(frase);
    const resp = await fetch(urlConteudo(id, docId), { method: "DELETE" });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    return { ok: true };
  } catch (_) {
    // Sem rede na hora de apagar? O pacote ficaria órfão no R2 para sempre. Anota a dívida e
    // paga na próxima sincronização — apagar material não pode depender de estar online.
    anotarExclusaoPendente(docId);
    return { ok: false, adiado: true };
  }
}

// Fila local (config.syncNuvem.aApagar) dos pacotes que ficaram para trás.
function anotarExclusaoPendente(docId) {
  const atual = estadoSyncNuvem().aApagar || [];
  if (atual.includes(docId)) return;
  marcar({ aApagar: [...atual, docId].slice(-500) });
}

// Drena a fila. Chamada em toda sincronização: um item que falhe de novo continua na fila.
async function drenarExclusoesPendentes(id) {
  const fila = estadoSyncNuvem().aApagar || [];
  if (!fila.length) return 0;
  const restam = [];
  let apagados = 0;
  for (const docId of fila) {
    try {
      const resp = await fetch(urlConteudo(id, docId), { method: "DELETE" });
      if (resp.ok) apagados++;
      else restam.push(docId);
    } catch (_) {
      restam.push(docId);
    }
  }
  marcar({ aApagar: restam });
  return apagados;
}

// Busca o conteúdo de UM material sob demanda (o aparelho que baixou só o esqueleto) e o
// grava no estado. É o que faz o iPad abrir uma aula sem ter a biblioteca inteira.
export async function garantirConteudoMaterial(docId) {
  const frase = fraseAtual();
  if (!frase) return { ok: false, motivo: "sem-senha" };
  const id = await idEmUso(frase);
  const env = await baixarConteudo(id, docId);
  if (!env) return { ok: false, motivo: "sem-conteudo" };
  const fatia = await decifrar(frase, env);
  if (!fatia || !Array.isArray(fatia.paginas)) return { ok: false, motivo: "conteudo-invalido" };
  store.aplicarConteudoMaterial(docId, fatia);
  return { ok: true, paginas: fatia.paginas.length };
}

// ---- estado/meta -----------------------------------------------------------
export function estadoSyncNuvem() {
  return (store.get().config && store.get().config.syncNuvem) || { conectado: false };
}
function marcar(patch) {
  store.setSyncNuvemMeta(patch);
}
// "Sincronizando" tem DUAS marcas: `config.syncNuvem.sincronizando` (persistida, só para a
// tela mostrar o spinner) e esta, de processo. Fechar/recarregar o app no meio de uma
// sincronização deixava a persistida presa em `true` para sempre — e isso barrava as
// sincronizações seguintes e deixava o botão "Sincronizar agora" desabilitado. A marca de
// processo morre junto com a página, então é ela que decide se há uma sync em andamento.
let emVoo = false;
// FILA ÚNICA de ciclos (Onda 4, 29/11/2026). A sincronização automática pula quando há uma em
// voo, mas a MANUAL não checava: um "sincronizar agora" (ou o teste) podia rodar junto de um
// ciclo automático. Dois ciclos simultâneos no mesmo aparelho leem o estado em momentos
// diferentes e um grava a base do outro — e a mesclagem seguinte lê "este aparelho apagou
// isso". Medido no teste de migração do cofre: uma questão criada em um aparelho sumiu dos
// dois. Agora sincronizar, restaurar e resolver pendência entram nesta fila, um de cada vez.
let filaCiclos = Promise.resolve();
function naFila(fn) {
  const p = filaCiclos.then(fn, fn);
  filaCiclos = p.catch(() => {});
  return p;
}

// A senha viva só na memória do processo? Não: fica em config.syncNuvem.frase (local, e é
// removida do snapshot antes de subir). Helper para lê-la.
function fraseAtual() {
  return (estadoSyncNuvem().frase || "").trim();
}

// ---- API de alto nível -----------------------------------------------------

// A senha do cofre é a ÚNICA credencial que existe: ela deriva o endereço (`cofreId`) e a chave
// de cifra. Não há conta, não há segundo fator, não há recuperação. Uma senha de 6 caracteres,
// que era o mínimo, está entre as primeiras de qualquer lista de dicionário: quem a adivinhar lê
// e SOBRESCREVE o estudo inteiro, em qualquer aparelho.
//
// 12 caracteres é o mínimo agora. Não é arbitrário: uma frase curta de 3 ou 4 palavras passa
// disso naturalmente, e é o que o gerador abaixo propõe.
const MIN_SENHA = 12;

// Lista curta de palavras comuns em português, sem acento e sem ambiguidade de grafia — o que
// importa numa frase-senha é ser fácil de digitar e de lembrar, não ter vocabulário rico.
// Quatro palavras destas 128 dão 2^28 combinações, e o app ainda intercala um número.
const PALAVRAS = ("agua areia arroz azul banco barco bolo bravo cabo caixa calor campo capa carro casa cedo ceu chave chuva cinza claro copo corda corpo costa dado dedo dente doce duro escada esfera falcao farol favo febre feira ferro festa fibra ficha filme fogo folha forte fruta fumo galho ganso garfo gelo gesso globo gosto grama grave greve grito grupo horta jarra jogo jornal junco justo lago lampada lapis largo leite lenco letra livro lobo lona luar lupa maca malha manga mapa marca massa mesa milho moeda molho monte morro motor muro nave neve ninho nobre noite norte nota nuvem obra onda ouro ovelha padre palco papel parede passo pato pedra peixe pena perto peso pinho placa planta ponte porta posto prato praia preto prova queda queijo raiz ramo rede regra remo rio risco roda rosa sabor saco sala selo sino sopa sorte sul teia telha tempo terra teto tigre tinta torre trave trigo tubo turma vaga vale vapor vela vento verde vidro vinho voz zebra").split(" ");

// Gera uma frase-senha com aleatoriedade do sistema (nunca `Math.random`, que é previsível).
export function sugerirFraseSenha() {
  const n = 4;
  const sorteio = new Uint32Array(n + 1);
  crypto.getRandomValues(sorteio);
  const palavras = [];
  for (let i = 0; i < n; i++) palavras.push(PALAVRAS[sorteio[i] % PALAVRAS.length]);
  // Um número no fim afasta a frase de qualquer lista pronta de combinações de palavras.
  return palavras.join("-") + "-" + (10 + (sorteio[n] % 90));
}

// FECHAR O ENDEREÇO ANTIGO (Onda 4). Enquanto o ponteiro existir, quem adivinhar a senha acha o
// cofre por ele. Apagá-lo completa a proteção; daí em diante, um aparelho novo entra com a
// senha E o código. Só apaga se o ponteiro aponta para o cofre deste aparelho.
export function fecharEnderecoAntigo() {
  return naFila(async () => {
    const frase = fraseAtual();
    const sy = estadoSyncNuvem();
    if (!frase || !sy.cofreId) throw new Error("Este aparelho ainda não está no endereço novo do cofre. Sincronize primeiro.");
    const legado = await cofreId(frase);
    const r = await fetch(urlCofre(legado), { method: "GET", headers: { Accept: "application/json" } });
    if (r.status === 404) { marcar({ enderecoAntigoFechadoEm: new Date().toISOString() }); return { ok: true, jaFechado: true }; }
    if (!r.ok) throw new Error(`Cofre: HTTP ${r.status} ao ler o endereço antigo.`);
    const etag = r.headers.get("ETag");
    const env = JSON.parse(await r.text());
    if (env.v !== ENVELOPE_PONTEIRO) throw new Error("O endereço antigo ainda guarda um cofre, não um ponteiro. Nada foi apagado.");
    const p = await decifrar(frase, env);
    if (!p || !p._movido || p._movido.para !== sy.cofreId) throw new Error("O ponteiro não aponta para o cofre deste aparelho. Nada foi apagado.");
    const d = await fetch(urlCofre(legado), { method: "DELETE", headers: { "If-Match": etag } });
    if (!d.ok) throw new Error(`Cofre: HTTP ${d.status} ao fechar o endereço antigo.`);
    marcar({ enderecoAntigoFechadoEm: new Date().toISOString() });
    return { ok: true };
  });
}

// Mensagem única, para as duas portas de entrada dizerem a mesma coisa.
function conferirSenha(frase) {
  if (frase.length < MIN_SENHA) {
    const e = new Error(
      `A senha do cofre precisa de pelo menos ${MIN_SENHA} caracteres. Ela é o endereço E a chave dos seus dados: ` +
      `quem a adivinhar lê e sobrescreve o seu estudo. Uma frase de 3 ou 4 palavras já resolve: use o botão "sugerir uma frase".`
    );
    e.code = "SENHA_CURTA";
    throw e;
  }
}

// Conecta este aparelho ao cofre: valida a senha contra o que já existe na nuvem (se houver)
// e faz a 1ª sincronização. Se o cofre estiver vazio, sobe o estado local.
// `criar: false` = só conecta a um cofre que EXISTE; se não achar, lança NAO_ENCONTRADO para a
// tela perguntar antes. Com o endereço antigo fechado, a senha sozinha não acha mais o cofre, e
// criar em silêncio deixaria o aparelho num cofre novo e vazio, separado do de verdade.
export async function conectarNuvem(frase, { endpoint, dica, codigo, criar = true } = {}) {
  if (!suportaSyncNuvem()) throw new Error("Este ambiente não suporta a sincronização na nuvem.");
  frase = (frase || "").trim();
  if (!frase) throw new Error("Escolha uma senha para o seu cofre.");
  // A exigência de senha forte vale para COFRE NOVO. Quem já tem um cofre criado com a senha
  // curta de antes precisa continuar entrando nele: barrar aqui trancaria o usuário para fora
  // dos próprios dados, que é pior que o risco que a regra evita.
  // O endereço (campo avançado) tem de valer JÁ na primeira consulta. Gravado só depois, como
  // era, a pergunta "este cofre existe?" ia para o endereço padrão — com um cofre próprio, o
  // app concluía errado e o cofre era criado no lugar errado. `restaurarDaNuvem` já fazia assim.
  if (endpoint !== undefined) marcar({ endpoint: (endpoint || "").trim() || undefined });
  // O endereço só muda DEPOIS de o cofre abrir: uma tentativa que falha (código errado, rede)
  // não pode deixar este aparelho conectado e sem endereço — ele criaria um cofre novo.
  const { id, env, legado } = await abrirCofrePorSenha(frase, codigo);
  marcar({ cofreId: id !== legado ? id : undefined }); // conectar é escolher o cofre pela senha
  if (!env && !criar) {
    const e = new Error("Não encontrei um cofre com essa senha.");
    e.code = "NAO_ENCONTRADO";
    throw e;
  }
  if (!env) conferirSenha(frase); // não existe cofre nesta senha: é criação
  // Grava a senha (e endpoint avançado) localmente ANTES de sincronizar.
  marcar({ frase, endpoint: (endpoint || "").trim() || undefined, ...(dica !== undefined ? { dica: String(dica).slice(0, 80) } : {}) });
  if (env) {
    // Cofre já existe: valida a senha decifrando. Se a senha estiver errada, aborta a conexão.
    try { await decifrar(frase, env); }
    catch (e) { marcar({ frase: "", conectado: false }); throw e; }
    // Entrou num cofre existente com senha fraca: avisa, sem bloquear. Trocar a senha move o
    // cofre de endereço, então é decisão do usuário e não coisa para fazer no meio de um login.
    if (frase.length < MIN_SENHA) {
      try { window.dispatchEvent(new CustomEvent("mentor:senha-fraca", { detail: { minimo: MIN_SENHA } })); } catch (_) {}
    }
  }
  marcar({ conectado: true, cofre: id.slice(0, 8), erro: "" });
  return sincronizarNuvem({ motivo: "conexao" });
}

// Restauração EXPLÍCITA (aparelho novo trazendo os dados pela senha): baixa e aplica o cofre
// SEM newest-wins — a intenção é claramente "trazer o que está na nuvem para cá". Valida a
// senha decifrando; erra se o cofre não existe (senha errada ou nunca sincronizou).
export function restaurarDaNuvem(frase, opcoes = {}) {
  return naFila(() => restaurarDaNuvemAgora(frase, opcoes));
}
async function restaurarDaNuvemAgora(frase, { endpoint, dica, codigo } = {}) {
  if (!suportaSyncNuvem()) throw new Error("Este ambiente não suporta a restauração segura.");
  frase = (frase || "").trim();
  // Sem mínimo aqui, de propósito: restaurar é o caminho de quem está TRAZENDO um cofre que já
  // existe para um aparelho novo. Exigir senha forte neste ponto trancaria para fora quem criou
  // o cofre quando o mínimo era 6.
  if (!frase) throw new Error("Digite a senha do seu cofre.");
  marcar({ frase, endpoint: (endpoint || "").trim() || undefined, ...(dica !== undefined ? { dica: String(dica).slice(0, 80) } : {}) });
  // Segue o ponteiro do endereço antigo: aplicar o ponteiro como estudo esvaziaria o aparelho.
  const { id, env: envRemoto, legado } = await abrirCofrePorSenha(frase, codigo);
  marcar({ cofreId: id !== legado ? id : undefined });
  if (!envRemoto) { marcar({ frase: "", conectado: false }); const e = new Error("Não há dados na nuvem para essa senha."); e.code = "COFRE_VAZIO"; throw e; }
  const remoto = await decifrar(frase, envRemoto); // lança SENHA_ERRADA se a senha não bate
  // O cofre é da conta: restaurar traz TODOS os concursos de uma vez. É a intenção
  // explícita de "trazer o que está na nuvem para cá", então substitui mesmo — a guarda
  // anti-perda de sincronizarNuvem é que protege o caminho automático.
  const merged = aplicarRemoto(store.get(), remoto);
  await store.importarBackup(merged, { semCarimbo: true });
  await salvarBase(id, remoto); // este aparelho agora é igual à nuvem
  const agora = new Date().toISOString();
  marcar({ conectado: true, cofre: id.slice(0, 8), ultimaSync: agora, baseEm: (remoto._sync && remoto._sync.atualizadoEm) || agora, ultimoResultado: "baixou", pendente: null, erro: "" });
  return { ok: true, acao: "baixou" };
}

// Restaura uma cópia de segurança SEM sobrescrever: a cópia entra como um terceiro lado da
// mesclagem, sem base. O que só existe na cópia volta; o que existe hoje continua; texto longo
// que difere vira conflito para decidir. A cópia nunca vence um campo curto (ela é o passado),
// e as marcas de exclusão dela não valem (apagariam o que foi recriado depois).
export async function restaurarBackupConflito(chave) {
  const b = await lerBackupConflito(chave);
  if (!b || !b.snap) throw new Error("Cópia de segurança não encontrada.");
  const state = store.get();
  const localSnap = montarSnapshotSync(state, dispositivoId());
  // v0.24g: cópia tirada ANTES de restaurar um backup = DESFAZER aquela restauração. Mesclar não
  // serve: num material que existe nos dois lados com texto diferente, a mescla fica com o lado
  // local, que é justamente a versão antiga trazida pelo backup. Aqui o estado volta a ser a cópia
  // (as páginas dos materiais protegidos vêm dela; as dos demais continuam no aparelho), e antes
  // disso o estado de agora também ganha a sua cópia obrigatória.
  if (b.resumo && b.resumo.tipo === "pre-restauracao") {
    // A cópia de AGORA leva o texto de tudo o que o desfazer apagaria ou reverteria (inclusive o
    // que foi editado depois da restauração), conferido; e é ela mesma desfazível (pre-restauracao).
    const cp = montarCopiaProtegida(state, b.snap, dispositivoId());
    await guardarCopiaObrigatoria(cp.snap, { lado: "antes de desfazer uma restauração", tipo: "pre-restauracao", docsComConteudo: cp.docsComConteudo });
    const copia = JSON.parse(JSON.stringify(b.snap));
    copia._sync = { ...localSnap._sync };
    await store.importarBackup(aplicarRemoto(state, copia));
    return { ok: true, mudou: true, conflitos: 0, desfez: true };
  }
  const antigo = JSON.parse(JSON.stringify(b.snap));
  antigo._sync = { ...(antigo._sync || {}), atualizadoEm: new Date(0).toISOString(), apagados: [] };
  const m = mesclar({ base: null, local: localSnap, remoto: antigo });
  if (mesmoConteudo(m.estado, localSnap)) return { ok: true, mudou: false };
  await guardarBackupConflito(localSnap, { lado: "antes de restaurar" });
  m.estado._sync = { ...localSnap._sync };
  // Com carimbo novo (sem `semCarimbo`): a restauração é uma alteração DESTE aparelho e sobe
  // na próxima sincronização, como qualquer outra.
  await store.importarBackup(aplicarRemoto(state, m.estado));
  return { ok: true, mudou: true, conflitos: m.conflitos.length };
}

export async function desconectarNuvem() {
  // Limpa também o status para o card não mostrar "Sincronizado há X" depois de desconectar.
  // A DICA sobrevive de propósito: sem a frase (que é apagada aqui), ela é o que resta para
  // você lembrar qual senha usou quando voltar a conectar neste aparelho.
  marcar({ conectado: false, frase: "", cofreId: undefined, pendente: null, ultimaSync: null, ultimoResultado: "", baseEm: "", erro: "", cofre: "" });
  await delBlob(CHAVE_BASE); // sem cofre, não há ancestral comum
}

// Núcleo: baixa o remoto (decifra), decide newest-wins com guarda anti-perda, e sobe/baixa.
export function sincronizarNuvem(opcoes = {}) {
  return naFila(() => cicloNuvem(opcoes));
}
async function cicloNuvem({ motivo = "manual", silencioso = false, _seguiu = false } = {}) {
  if (!suportaSyncNuvem()) { if (!silencioso) throw new Error("Ambiente sem suporte à nuvem."); return { ok: false, motivo: "sem-suporte" }; }
  const frase = fraseAtual();
  if (!frase) { if (!silencioso) throw new Error("Sem senha configurada. Conecte-se primeiro."); return { ok: false, motivo: "sem-senha" }; }
  emVoo = true; // marca de PROCESSO (some ao recarregar) — a de estado abaixo é só para a tela
  marcar({ sincronizando: true });
  try {
    // Endereço aleatório (Onda 4): migra na 1ª vez; se a migração for adiada, segue no antigo.
    const id = (await garantirEnderecoAleatorio(frase)) || (await idEmUso(frase));
    await drenarExclusoesPendentes(id); // paga a dívida de pacotes apagados offline
    await drenarTranscricoesPendentes(id, frase); // e a de transcrições que não subiram
    const state = store.get();
    const carimboInicio = state.modificadoEm || "";
    const localSnap = montarSnapshotSync(state, dispositivoId());
    const envRemoto = await baixarEnvelope(id);
    if (envRemoto && envRemoto.v === ENVELOPE_PONTEIRO) {
      // O endereço em uso virou ponteiro (outro aparelho acabou de migrar): NUNCA mesclar o
      // ponteiro como se fosse o estudo. Segue para o endereço novo e recomeça, uma vez.
      const p = await decifrar(frase, envRemoto);
      const para = p && p._movido && p._movido.para;
      if (!para || _seguiu) throw new Error("O cofre mudou de endereço, mas o ponteiro é inválido.");
      await copiarBase(id, para);
      marcar({ cofreId: para, cofre: para.slice(0, 8) });
      etagLido = null;
      emVoo = false;
      return cicloNuvem({ motivo, silencioso, _seguiu: true }); // já está na fila: chama direto
    }
    const remoto = envRemoto ? await decifrar(frase, envRemoto) : null;
    const agora = new Date().toISOString();
    const base = remoto ? await lerBase(id) : null;

    // MESCLAGEM EM 3 VIAS (src/mesclagem.js) no lugar do "o mais recente vence": o que cada
    // aparelho fez entra, e só é conflito o que os dois mudaram no mesmo lugar.
    const c = cicloSync({ base, localSnap, remoto, agora, dispositivo: dispositivoId() });
    const pl = peso(localSnap), pr = peso(remoto);
    const tl = pesoTexto(localSnap), tr = pesoTexto(remoto);

    // GUARDA ANTI-PERDA, agora segunda rede: o resultado encolheria muito um dos lados.
    if (c.guarda) {
      await guardarBackupConflito(localSnap, { lado: "este aparelho" });
      if (remoto) await guardarBackupConflito(remoto, { lado: "nuvem" });
      marcar({ sincronizando: false, ultimoResultado: "reduziria", pendente: { dir: c.mudaLocal ? "baixar" : "subir", local: pl, remoto: pr, textoLocal: tl, textoRemoto: tr }, ultimoConflitoEm: agora, erro: "" });
      return { ok: false, motivo: "reduziria", local: pl, remoto: pr };
    }

    // Backup SÓ quando há conflito de verdade. Antes era a cada sincronização, e o backup que
    // importava era empurrado para fora pelos irrelevantes.
    const conflitosReais = (c.conflitos || []).filter((x) => !x.automatico).length;
    if (conflitosReais) {
      await guardarBackupConflito(localSnap, { lado: "este aparelho", conflitos: conflitosReais });
      await guardarBackupConflito(remoto, { lado: "nuvem", conflitos: conflitosReais });
    }

    if (c.acao === "igual") {
      // É o caso de toda varredura periódica: regravar vários MB a cada 3 minutos sem nada ter
      // mudado seria desgaste à toa. Só grava se a base não existe ou ficou diferente.
      if (!base || !mesmoConteudo(base, c.mesclado)) await salvarBase(id, c.mesclado);
      marcar({ sincronizando: false, ultimaSync: agora, baseEm: c.mesclado._sync.atualizadoEm, ultimoResultado: "igual", pendente: null, erro: "" });
      return { ok: true, acao: "igual" };
    }

    // O usuário editou algo enquanto a rede trabalhava? Aplicar agora apagaria a edição. Não
    // aplica, não envia e não move a base: a próxima sincronização (que a própria edição
    // dispara) refaz a mesclagem já com ela.
    const editouNoMeio = () => (store.get().modificadoEm || "") !== carimboInicio;
    if (editouNoMeio()) {
      marcar({ sincronizando: false, ultimoResultado: "adiado", erro: "" });
      return { ok: true, acao: "adiado" };
    }

    let envio = { enviados: 0, preservados: 0, falhas: [], total: 0 };
    if (c.mudaRemoto) {
      // ORDEM IMPORTA: o conteúdo dos materiais sobe ANTES do esqueleto. O snapshot é o
      // índice do que existe na nuvem; publicá-lo primeiro abriria uma janela em que outro
      // aparelho baixaria fichas apontando para objetos que ainda não estão lá.
      envio = await subirConteudosAlterados(id, frase, localSnap, remoto, state, c.mesclado);
      const tr = await subirTranscricoesAlteradas(id, frase, remoto, c.mesclado); // texto das aulas, também antes do esqueleto
      envio.falhas.push(...tr.falhas.map((f) => ({ ...f, titulo: `transcrição de «${f.titulo}»` })));
      await subirEnvelope(id, await cifrar(frase, c.mesclado)); // 412 lança CONFLITO, e a base não se move
    }
    if (c.mudaLocal) {
      if (editouNoMeio()) {
        // A nuvem já tem o resultado, este aparelho ainda não. A base NÃO avança: na próxima
        // vez, base antiga + local editado + nuvem mesclada dão o resultado certo.
        marcar({ sincronizando: false, ultimaSync: agora, ultimoResultado: "adiado", erro: "" });
        return { ok: true, acao: "adiado" };
      }
      await store.importarBackup(aplicarRemoto(state, c.mesclado), { semCarimbo: true });
    }
    await salvarBase(id, c.mesclado);
    // Materiais que não subiram não são "erro de sincronização" (o resto foi), mas também não
    // podem sumir em silêncio: ficam registrados e a próxima sincronização tenta de novo.
    const aviso = envio.falhas.length
      ? `${envio.falhas.length} ${envio.falhas.length === 1 ? "material não subiu" : "materiais não subiram"} (tentarei de novo na próxima sincronização): ${envio.falhas.slice(0, 3).map((f) => f.titulo).join(", ")}${envio.falhas.length > 3 ? "…" : ""}`
      : "";
    const resultado = c.acao === "ambos" ? "mesclou" : c.acao === "baixar" ? "baixou" : "subiu";
    marcar({ sincronizando: false, ultimaSync: agora, baseEm: c.mesclado._sync.atualizadoEm, ultimoResultado: resultado, pendente: null, erro: aviso, subindoConteudo: null, ...(conflitosReais ? { ultimoConflitoEm: agora } : {}) });
    return { ok: true, acao: resultado, conteudo: envio, conflitos: conflitosReais };
  } catch (e) {
    marcar({ sincronizando: false, ultimoResultado: "erro", erro: e.message });
    if (!silencioso) throw e;
    return { ok: false, erro: e.message };
  } finally {
    emVoo = false;
  }
}

// Resolve a decisão pendente (quando a sync reduziria os dados). "local" = mantém os deste
// aparelho e envia; "nuvem" = baixa e aplica o que está na nuvem (com backup).
export function resolverPendenciaNuvem(escolha) {
  return naFila(() => resolverPendenciaAgora(escolha));
}
async function resolverPendenciaAgora(escolha) {
  if (!suportaSyncNuvem()) return { ok: false };
  const frase = fraseAtual();
  if (!frase) return { ok: false };
  const id = await idEmUso(frase);
  const agora = new Date().toISOString();
  const state = store.get();
  const localSnap = montarSnapshotSync(state, dispositivoId());
  if (escolha === "local") {
    // Sem remoto anterior para comparar: manda o conteúdo de todos os materiais. É o caminho
    // "mantenha os deste aparelho", então subir a mais é o lado seguro do erro.
    await subirConteudosAlterados(id, frase, localSnap, null, state);
    await baixarEnvelope(id); // renova o ETag: a gravação continua condicional
    localSnap._sync = { ...localSnap._sync, formato: FORMATO_SYNC };
    await subirEnvelope(id, await cifrar(frase, localSnap));
    await salvarBase(id, localSnap);
    marcar({ ultimaSync: agora, baseEm: localSnap._sync.atualizadoEm, ultimoResultado: "subiu", pendente: null, ultimoConflitoEm: "", erro: "" });
    return { ok: true, acao: "subiu" };
  }
  const envRemoto = await baixarEnvelope(id);
  if (envRemoto && envRemoto.v === ENVELOPE_PONTEIRO) {
    // Nunca aplicar o ponteiro como estudo: a próxima sincronização segue o endereço novo.
    const e = new Error("O cofre mudou de endereço agora há pouco. Sincronize de novo e escolha outra vez.");
    e.code = "MOVIDO";
    throw e;
  }
  const remoto = envRemoto ? await decifrar(frase, envRemoto) : null;
  if (!remoto) return { ok: false };
  await guardarBackupConflito(localSnap, { lado: "este aparelho" });
  const merged = aplicarRemoto(state, remoto);
  await store.importarBackup(merged, { semCarimbo: true });
  await salvarBase(id, remoto);
  marcar({ ultimaSync: agora, baseEm: (remoto._sync && remoto._sync.atualizadoEm) || agora, ultimoResultado: "baixou", pendente: null, ultimoConflitoEm: "", erro: "" });
  return { ok: true, acao: "baixou" };
}

// Sincronização ao FECHAR (best-effort). Chamada pelo main.js junto do sync de arquivo.
export async function sincronizarNuvemAoFechar() {
  if (!estadoSyncNuvem().conectado) return;
  try { await sincronizarNuvem({ motivo: "fechar", silencioso: true }); } catch (_) {}
}

// ---- Sincronização AUTOMÁTICA ---------------------------------------------
// Antes a nuvem só era consultada ao ABRIR e ao FECHAR. Com o app aberto o dia inteiro (ou
// com a aba do celular apenas "congelada" pelo sistema, sem evento de fechamento confiável),
// o que era editado num aparelho demorava a aparecer no outro. Agora o app se mantém em dia
// sozinho, em quatro momentos:
//   • ENVIA alguns segundos depois de qualquer alteração (debounce, não atrapalha digitação);
//   • ENVIA quando a aba/janela é escondida (no celular é o único instante garantido);
//   • BAIXA quando o app volta ao foco e a cada poucos minutos com ele aberto;
//   • ENVIA quando a conexão volta.
const AUTO_DEBOUNCE_MS = 6000;      // espera depois da última alteração antes de enviar
const AUTO_INTERVALO_MS = 3 * 60 * 1000; // varredura periódica com o app em foco
const AUTO_MIN_INTERVALO_MS = 15000; // piso padrão entre duas sincronizações
// Voltar ao app é o momento em que o usuário mais espera ver o que fez no outro aparelho:
// piso curto, senão uma sincronização recente "engole" a volta ao foco (visto em teste).
const AUTO_MIN_VOLTA_MS = 4000;

let autoLigado = false;
let autoTimer = null;
let autoUltimoEm = 0;
let autoModificadoVisto = "";

// Dispara uma sincronização silenciosa se fizer sentido. Nunca lança.
// `piso` = tempo mínimo desde a última sincronização (0 = sempre).
async function autoSync(motivo, { piso = AUTO_MIN_INTERVALO_MS } = {}) {
  const st = estadoSyncNuvem();
  // Conflito pendente = o usuário precisa decidir; sincronizar em laço só geraria backups.
  if (!st.conectado || emVoo || st.pendente) return;
  // Geração de IA em curso: NÃO sincronizar. `sincronizarNuvem` pode decidir "baixar" e
  // chamar importarBackup, que troca o estado inteiro — os flashcards/questões recém-criados
  // sumiriam e a tela de destino abriria sem eles. É o cenário típico do celular, onde
  // esconder e voltar a aba (tela apagando durante uma geração longa) dispara uma sync.
  if (store.geracaoEmAndamento && store.geracaoEmAndamento()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  const agora = Date.now();
  if (agora - autoUltimoEm < piso) return;
  autoUltimoEm = agora;
  try { await sincronizarNuvem({ motivo, silencioso: true }); } catch (_) {}
  // Baixar altera o estado (e dispara o subscribe): evita o eco de uma segunda sync inútil.
  autoModificadoVisto = store.get().modificadoEm || "";
  clearTimeout(autoTimer);
  autoTimer = null;
}

// Liga os gatilhos automáticos (uma única vez) e já faz a sincronização de abertura.
export function iniciarSyncNuvemAuto() {
  if (autoLigado || !suportaSyncNuvem()) return;
  autoLigado = true;
  autoModificadoVisto = store.get().modificadoEm || "";
  // Processo novo: nenhuma sync pode estar em andamento. Limpa a marca órfã deixada por um
  // fechamento no meio do caminho (senão a tela mostra spinner e o botão fica desabilitado).
  if (estadoSyncNuvem().sincronizando) marcar({ sincronizando: false });

  // 1) Qualquer alteração real de dados (config.syncNuvem não carimba modificadoEm, então
  //    os próprios metadados de sync não realimentam o laço).
  store.subscribe(() => {
    const m = store.get().modificadoEm || "";
    if (!m || m === autoModificadoVisto) return;
    autoModificadoVisto = m;
    if (!estadoSyncNuvem().conectado) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => autoSync("alteracao", { piso: 0 }), AUTO_DEBOUNCE_MS);
  });

  // 2) Aba escondida (celular trocando de app) → envia agora; voltou ao foco → busca o novo.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(autoTimer); autoSync("escondeu", { piso: 0 }); }
    else autoSync("voltou", { piso: AUTO_MIN_VOLTA_MS });
  });
  window.addEventListener("focus", () => autoSync("foco", { piso: AUTO_MIN_VOLTA_MS }));
  window.addEventListener("online", () => autoSync("online", { piso: 0 }));

  // 3) Varredura periódica só com o app à vista (aba de fundo não gasta rede/bateria).
  setInterval(() => { if (!document.hidden) autoSync("periodico"); }, AUTO_INTERVALO_MS);

  // 4) Abertura.
  autoSync("boot", { piso: 0 });
}

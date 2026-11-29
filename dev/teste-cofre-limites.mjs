// Teste: o cofre não deixa um PUT anônimo fazer o armazenamento pago crescer sem limite, e
// isso não atrapalha o uso real (Onda 1-S da reconstrução, 29/11/2026).
//
// Diferente de teste-cofre.mjs, que lê o fonte, este EXECUTA as Pages Functions reais contra
// um R2 falso em memória. O cenário do uso real usa os tamanhos medidos no R2 em 29/11/2026.
//
// Uso: node dev/teste-cofre-limites.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const importar = (p) => import(pathToFileURL(resolve(aqui, "..", p)).href);
const Cofre = await importar("functions/v1/cofre/[id].js");
const Pacote = await importar("functions/v1/cofre/[id]/p/[doc].js");
const { TETO_COFRES_NOVOS_DIA, TETO_BYTES_NOVOS_DIA } = await importar("cofre-servidor/orcamento.js");

// R2 falso: o suficiente da API que as funções usam (get, head, put com onlyIf, delete).
function r2Falso() {
  const m = new Map();
  let n = 0;
  const objeto = (k) => {
    const v = m.get(k);
    if (!v) return null;
    return { etag: v.etag, httpEtag: `"${v.etag}"`, size: v.texto.length, customMetadata: v.meta || {}, body: v.texto, json: async () => JSON.parse(v.texto), text: async () => v.texto };
  };
  return {
    mapa: m,
    puts: 0,
    async get(k) { return objeto(k); },
    async head(k) { return objeto(k); },
    async put(k, texto, opts = {}) {
      const atual = m.get(k);
      if (opts.onlyIf && opts.onlyIf.etagMatches && (!atual || atual.etag !== opts.onlyIf.etagMatches)) return null;
      this.puts++;
      m.set(k, { texto: String(texto), etag: "e" + ++n, meta: opts.customMetadata });
      return { etag: "e" + n };
    },
    async delete(k) { m.delete(k); },
  };
}

const envelope = (bytes) => {
  const base = { v: 3, salt: "s", iv: "i", ct: "" };
  return JSON.stringify({ ...base, ct: "x".repeat(Math.max(0, bytes - JSON.stringify(base).length)) });
};
const idDe = (i) => ("cofre" + String(i).padStart(4, "0")).padEnd(43, "a");
// Como o app real (0.9.0+): lê a versão e manda `If-Match`, ou `If-None-Match: *` ao criar.
// `cego` = como o app antigo, sem pré-condição nenhuma (desde a Onda 4, recusado com 428).
const put = async (env, id, bytes, headers = {}, { cego = false } = {}) => {
  const h = { ...headers };
  if (!cego && !h["If-Match"] && !h["If-None-Match"]) {
    const atual = await env.COFRE_R2.head("cofre:" + id);
    if (atual) h["If-Match"] = atual.httpEtag; else h["If-None-Match"] = "*";
  }
  return Cofre.onRequestPut({ env, params: { id }, request: new Request("https://x/v1/cofre/" + id, { method: "PUT", body: envelope(bytes), headers: h }) });
};
const del = async (env, id, headers = {}) =>
  Cofre.onRequestDelete({ env, params: { id }, request: new Request("https://x/v1/cofre/" + id, { method: "DELETE", headers }) });
const putP = async (env, id, doc, bytes) =>
  Pacote.onRequestPut({ env, params: { id, doc }, request: new Request(`https://x/v1/cofre/${id}/p/${doc}`, { method: "PUT", body: envelope(bytes) }) });
const contador = async (r2) => {
  const k = [...r2.mapa.keys()].find((x) => x.startsWith("ctl:dia:"));
  return k ? JSON.parse(r2.mapa.get(k).texto) : { cofresNovos: 0, bytesNovos: 0 };
};

const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const silenciar = console.log; console.log = () => {}; // os logs de evento das funções poluiriam a saída

// 1. Uso real: o primeiro envio completo (495 materiais de ~105 KB + envelope de 31,5 MB) passa.
{
  const r2 = r2Falso(); const env = { COFRE_R2: r2 };
  let recusados = 0;
  for (let i = 0; i < 495; i++) if ((await putP(env, idDe(1), "doc" + i, 105_000)).status !== 200) recusados++;
  const r = await put(env, idDe(1), 31_500_000);
  ok(recusados === 0 && r.status === 200, `o primeiro envio real tem de passar (recusados: ${recusados}, envelope: ${r.status})`);
  const c = await contador(r2);
  ok(c.cofresNovos === 1, "criar o cofre conta 1 cofre novo");
  // 2. Sincronizações seguintes (regravar o que existe) não contam e não são barradas.
  const antes = c.bytesNovos;
  for (let i = 0; i < 50; i++) await put(env, idDe(1), 31_500_000);
  for (let i = 0; i < 100; i++) await putP(env, idDe(1), "doc" + i, 110_000);
  ok((await contador(r2)).bytesNovos === antes, "regravar objetos existentes não pode entrar no orçamento");
}

// 3. Teto de cofres novos por dia: o seguinte recebe 429 com Retry-After, e nada é gravado.
{
  const r2 = r2Falso(); const env = { COFRE_R2: r2 };
  for (let i = 0; i < TETO_COFRES_NOVOS_DIA; i++) ok((await put(env, idDe(10 + i), 1000)).status === 200, `cofre novo ${i + 1} deve passar`);
  const putsAntes = r2.puts;
  const r = await put(env, idDe(99), 1000);
  ok(r.status === 429, `cofre novo acima do teto deve receber 429 (recebeu ${r.status})`);
  ok(Number(r.headers.get("Retry-After")) > 0, "o 429 deve dizer quando tentar de novo");
  ok((await r.json()).codigo === "LIMITE_DIARIO", "o 429 deve ter código próprio");
  ok(r2.puts === putsAntes && !r2.mapa.has("cofre:" + idDe(99)), "a recusa não pode gravar nada (nem o cofre, nem o contador)");
  ok((await put(env, idDe(10), 2000)).status === 200, "regravar um cofre existente continua permitido depois do teto");
}

// 4. Orçamento de bytes: material novo acima do orçamento é recusado; regravar o existente, não.
{
  const r2 = r2Falso(); const env = { COFRE_R2: r2 };
  ok((await putP(env, idDe(1), "doc-a", 1000)).status === 200, "material novo dentro do orçamento passa");
  const k = [...r2.mapa.keys()].find((x) => x.startsWith("ctl:dia:"));
  r2.mapa.set(k, { texto: JSON.stringify({ cofresNovos: 0, bytesNovos: TETO_BYTES_NOVOS_DIA - 500 }), etag: "z" });
  ok((await putP(env, idDe(1), "doc-b", 1000)).status === 429, "material novo que estoura o orçamento recebe 429");
  ok((await putP(env, idDe(1), "doc-a", 1000)).status === 200, "regravar material existente passa mesmo com o orçamento esgotado");
}

// 5. Teto por material e por cofre.
{
  const env = { COFRE_R2: r2Falso() };
  ok((await putP(env, idDe(1), "grande", 4 * 1024 * 1024 + 10)).status === 413, "material acima de 4 MB recebe 413");
  ok((await putP(env, idDe(1), "real", 1_050_000)).status === 200, "o maior material real (1,05 MB) passa");
  ok((await put(env, idDe(2), 96 * 1024 * 1024 + 10)).status === 413, "cofre acima de 96 MB recebe 413");
}

// 6. O que já existia continua igual: If-Match errado dá 412; GET não alcança o contador.
{
  const r2 = r2Falso(); const env = { COFRE_R2: r2 };
  await put(env, idDe(1), 1000);
  ok((await put(env, idDe(1), 1000, { "If-Match": '"nao-e-esse"' })).status === 412, "If-Match divergente continua dando 412");
  const g = await Cofre.onRequestGet({ env, params: { id: "ctl:dia:2026-11-29" }, request: new Request("https://x") });
  ok(g.status === 400, "o contador não pode ser lido pelo endpoint (id inválido)");
}

// 7. Formato (Onda 1): cofre gravado pelo app novo não aceita gravação do app antigo.
{
  const r2 = r2Falso(); const env = { COFRE_R2: r2 };
  const novo = { "X-Mentor-Formato": "2" };
  ok((await put(env, idDe(1), 1000, { ...novo, "If-None-Match": "*" })).status === 200, "app novo cria o cofre (If-None-Match: *)");
  ok(r2.mapa.get("cofre:" + idDe(1)).meta?.formato === "2", "o cofre guarda o formato de quem gravou");
  // App antigo (sem pré-condição): desde a Onda 4 é recusado antes de qualquer outra regra.
  const antigo = await put(env, idDe(1), 1000, {}, { cego: true });
  ok(antigo.status === 428 && (await antigo.json()).codigo === "PRECONDICAO", "app antigo (sem pré-condição) recebe 428");
  // Pré-condição certa, formato antigo declarado: continua barrado pelo formato.
  const formatoVelho = await put(env, idDe(1), 1000, { "X-Mentor-Formato": "1" });
  ok(formatoVelho.status === 409 && (await formatoVelho.json()).codigo === "ATUALIZE", "formato antigo num cofre do formato novo recebe 409 ATUALIZE");
  ok((await put(env, idDe(1), 1000, novo)).status === 200, "app novo continua gravando");
  ok((await put(env, idDe(1), 1000, { ...novo, "If-None-Match": "*" })).status === 412, "criar um cofre que já existe dá 412 (não sobrescreve)");
  // Compatibilidade: cofre gravado sem formato (antes da Onda 1) é regravado pelo app novo.
  await put(env, idDe(2), 1000);
  ok((await put(env, idDe(2), 1000, novo)).status === 200 && r2.mapa.get("cofre:" + idDe(2)).meta?.formato === "2", "o app novo grava e o cofre passa ao formato novo");
}

// 8. Onda 4: pré-condição obrigatória, endereço antigo vira ponteiro só de leitura, DELETE.
{
  const r2 = r2Falso(); const env = { COFRE_R2: r2 };
  const novo = { "X-Mentor-Formato": "2" };
  ok((await put(env, idDe(5), 1000, novo, { cego: true })).status === 428, "criar sem If-None-Match: * recebe 428");
  ok(!r2.mapa.has("cofre:" + idDe(5)), "a recusa não cria nada");
  ok((await put(env, idDe(5), 1000, novo)).status === 200, "criar com If-None-Match: * passa");
  ok((await put(env, idDe(5), 1000, novo, { cego: true })).status === 428, "regravar sem If-Match recebe 428");
  // Ponteiro: grava com X-Mentor-Movido e daí em diante é só de leitura.
  ok((await put(env, idDe(5), 500, { ...novo, "X-Mentor-Movido": "1" })).status === 200, "gravar o ponteiro (X-Mentor-Movido) passa");
  ok(r2.mapa.get("cofre:" + idDe(5)).meta?.movido === "1", "o cofre fica marcado como movido");
  const depois = await put(env, idDe(5), 1000, novo);
  ok(depois.status === 410 && (await depois.json()).codigo === "MOVIDO", "endereço movido recusa gravação (410 MOVIDO)");
  ok((await putP(env, idDe(5), "doc-x", 1000)).status === 410, "endereço movido recusa conteúdo novo (410)");
  const g = await Cofre.onRequestGet({ env, params: { id: idDe(5) }, request: new Request("https://x") });
  ok(g.status === 200, "o ponteiro continua legível");
  // DELETE exige If-Match com a versão lida.
  ok((await del(env, idDe(5))).status === 428, "DELETE sem If-Match recebe 428");
  ok((await del(env, idDe(5), { "If-Match": '"outra"' })).status === 412, "DELETE com versão errada recebe 412");
  ok((await del(env, idDe(5), { "If-Match": (await r2.head("cofre:" + idDe(5))).httpEtag })).status === 200 && !r2.mapa.has("cofre:" + idDe(5)), "DELETE com a versão certa apaga");
  ok((await del(env, idDe(5), { "If-Match": '"x"' })).status === 404, "DELETE de cofre inexistente: 404");
}

console.log = silenciar;
if (erros.length) {
  console.error("FALHOU:\n- " + erros.join("\n- "));
  process.exit(1);
}
console.log("OK: limites diários de criação no cofre; uso real passa; pré-condição obrigatória, ponteiro só de leitura e DELETE condicional");

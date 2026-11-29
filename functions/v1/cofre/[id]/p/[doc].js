// Conteúdo de UM material do cofre — páginas e descrições de figura, cifradas com a mesma
// senha do cofre principal (envelope { v, salt, iv, ct }, igual ao de `/v1/cofre/:id`).
//
// Por que existe: o snapshot levava o texto de todas as páginas junto. Medido em 20/08/2026,
// com o curso completo do cursinho: 128,6 MB de snapshot, dos quais 112,7 MB eram texto de
// página. Para abrir UMA aula, o iPad tinha de baixar, decifrar e fazer JSON.parse dos 128 MB
// — é assim que um app multi-aparelho vira um app de desktop. Agora o esqueleto (metadados de
// todos os materiais) fica no objeto principal e cada material tem o seu, buscado ao abrir.
//
// Ganho colateral, e não menor: a subida vira INCREMENTAL. Apostila não muda; uma sessão de
// estudo mexe em revisões e questões. Só o material cujo hash mudou sobe de novo.
//
// Mesmo desenho de segurança do cofre principal: sem autenticação por design (o id é o hash
// da senha e o conteúdo é cifrado de ponta a ponta), CORS liberado porque o desktop Tauri
// chama de `tauri://localhost`, e um teto por requisição como única barreira contra abuso.

// Teto por MATERIAL. Medido no R2 em 29/11/2026: o maior objeto real tem 1,05 MB (cifrado e
// comprimido; o p99 é 0,65 MB). 4 MB dão quase 4× de folga. O teto anterior, 24 MB, deixava
// cada PUT anônimo encher o armazenamento 20 vezes mais rápido que o necessário.
const LIMITE_BYTES = 4 * 1024 * 1024;

import { reservarCriacao, respostaLimite } from "../../../../../cofre-servidor/orcamento.js";
const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const DOC_RE = /^[A-Za-z0-9_-]{1,64}$/;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Max-Age": "86400",
};
const json = (obj, status) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...CORS } });

const chave = (id, doc) => "cofre:" + id + ":p:" + doc;

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestGet(context) {
  const { id, doc } = context.params;
  if (!ID_RE.test(id) || !DOC_RE.test(doc)) return json({ erro: "id inválido" }, 400);
  if (!context.env.COFRE_R2) return json({ erro: "nenhum armazenamento vinculado" }, 500);
  const obj = await context.env.COFRE_R2.get(chave(id, doc));
  if (!obj) return new Response("", { status: 404, headers: CORS });
  return new Response(obj.body, { status: 200, headers: { "Content-Type": "application/json", ...CORS } });
}

export async function onRequestPut(context) {
  const { id, doc } = context.params;
  if (!ID_RE.test(id) || !DOC_RE.test(doc)) return json({ erro: "id inválido" }, 400);
  if (!context.env.COFRE_R2) return json({ erro: "nenhum armazenamento vinculado" }, 500);
  const body = await context.request.text();
  if (body.length > LIMITE_BYTES) return json({ erro: "material grande demais" }, 413);
  try {
    const env0 = JSON.parse(body);
    if (!env0 || !env0.ct || !env0.iv || !env0.salt) return json({ erro: "envelope inválido" }, 400);
  } catch (_) {
    return json({ erro: "corpo não é JSON" }, 400);
  }
  // Endereço antigo que virou ponteiro (Onda 4): só de leitura também para o conteúdo, senão
  // um aparelho desatualizado continuaria subindo material para um lugar que ninguém lê.
  const principal = await context.env.COFRE_R2.head("cofre:" + id);
  if (principal && principal.customMetadata && principal.customMetadata.movido === "1") {
    return json({ erro: "Este cofre mudou de endereço. Atualize o Mentor neste aparelho.", codigo: "MOVIDO" }, 410);
  }
  // Material novo é CRIAÇÃO e entra no orçamento diário de bytes. Não se exige que o cofre
  // principal já exista: o app sobe o conteúdo ANTES do envelope (sync-nuvem.js), para o
  // envelope nunca apontar para conteúdo ausente — exigir quebraria a criação de um cofre.
  if (!(await context.env.COFRE_R2.head(chave(id, doc)))) {
    const r = await reservarCriacao(context.env.COFRE_R2, { bytes: body.length, cofreNovo: false });
    if (!r.ok) return respostaLimite(r.motivo, CORS);
  }
  await context.env.COFRE_R2.put(chave(id, doc), body, {
    httpMetadata: { contentType: "application/json" },
  });
  return json({ ok: true, bytes: body.length }, 200);
}

// Apagar o pacote de um material que não existe mais. Sem isto, cada material excluído deixa
// um objeto órfão no R2 para sempre — ninguém o lê, mas ele ocupa espaço e cresce com o uso.
// É best-effort no cliente: se o app estiver offline na hora da exclusão, o órfão fica (e
// custa alguns KB), o que é preferível a segurar a exclusão local esperando a rede.
export async function onRequestDelete(context) {
  const { id, doc } = context.params;
  if (!ID_RE.test(id) || !DOC_RE.test(doc)) return json({ erro: "id inválido" }, 400);
  if (!context.env.COFRE_R2) return json({ erro: "nenhum armazenamento vinculado" }, 500);
  await context.env.COFRE_R2.delete(chave(id, doc));
  return json({ ok: true }, 200);
}

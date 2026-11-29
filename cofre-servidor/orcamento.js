// Orçamento diário de CRIAÇÃO no cofre (Onda 1-S da reconstrução, 29/11/2026).
//
// Por que existe: o endpoint do cofre não tem autenticação por desenho (o id é o hash da
// senha e o conteúdo é cifrado) e NÃO está atrás do Cloudflare Access, porque o app desktop
// não passa pelo login. Com o R2 no plano pago, qualquer um que leia o repositório público
// podia criar cofres e materiais à vontade, e o armazenamento acumulado vira cobrança.
//
// O que se limita é só o que faz o armazenamento CRESCER: objeto novo. Regravar um objeto que
// já existe (cada sincronização do usuário) troca o conteúdo sem somar espaço, e fica de fora.
// Medido em 29/11/2026: o primeiro envio completo do usuário cria ~84 MB (envelope de 31,5 MB
// e 495 materiais somando 52 MB). Os tetos abaixo deixam folga para isso e para trocar a
// senha (que cria um cofre novo), e limitam o pior abuso a ~0,5 GB por dia.
//
// Por que um objeto no R2, e não o KV nem o "Rate Limiting binding": o binding não funciona em
// Pages Functions, e o KV gratuito aceita só 1.000 gravações por dia, que o próprio primeiro
// envio (495 materiais) quase esgota. O contador só é lido e gravado quando há CRIAÇÃO, que é
// rara no uso normal. A contagem não é atômica: duas criações simultâneas podem passar um
// pouco do teto. Para barrar abuso de armazenamento, isso basta.
export const TETO_COFRES_NOVOS_DIA = 3;
export const TETO_BYTES_NOVOS_DIA = 500 * 1000 * 1000;

const chaveDia = (agora) => "ctl:dia:" + agora.toISOString().slice(0, 10);

// Reserva espaço para UM objeto novo. Devolve { ok: true } ou { ok: false, motivo }.
// A recusa NÃO grava nada: quem martela o endpoint acima do teto não gera escrita no R2.
// `tetoCofres`: só o teste local o muda (variável COFRE_TETO_NOVOS_DIA no `wrangler pages dev`),
// porque um roteiro de migração cria mais de 3 cofres numa execução. Na produção não há a
// variável e vale o teto acima.
export function tetoCofresDoAmbiente(env) {
  const n = Number(env && env.COFRE_TETO_NOVOS_DIA);
  return Number.isInteger(n) && n > 0 ? n : TETO_COFRES_NOVOS_DIA;
}

export async function reservarCriacao(r2, { bytes, cofreNovo, tetoCofres = TETO_COFRES_NOVOS_DIA }, agora = new Date()) {
  const k = chaveDia(agora);
  const obj = await r2.get(k);
  let c = { cofresNovos: 0, bytesNovos: 0 };
  if (obj) {
    try { c = { ...c, ...(await obj.json()) }; } catch (_) { /* contador ilegível: recomeça */ }
  }
  if (cofreNovo && c.cofresNovos >= tetoCofres) return { ok: false, motivo: "cofres-novos" };
  if (c.bytesNovos + bytes > TETO_BYTES_NOVOS_DIA) return { ok: false, motivo: "bytes-novos" };
  if (cofreNovo) c.cofresNovos++;
  c.bytesNovos += bytes;
  await r2.put(k, JSON.stringify(c), { httpMetadata: { contentType: "application/json" } });
  return { ok: true };
}

// Resposta padrão da recusa. 429 + Retry-After até a virada do dia (UTC).
export function respostaLimite(motivo, cors, agora = new Date()) {
  const amanha = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1);
  const seg = Math.max(60, Math.ceil((amanha - agora.getTime()) / 1000));
  console.log(JSON.stringify({ evento: "cofre-limite-diario", motivo }));
  return new Response(
    JSON.stringify({ erro: "limite diário de criação no cofre atingido; tente amanhã", codigo: "LIMITE_DIARIO", motivo }),
    { status: 429, headers: { "Content-Type": "application/json", "Retry-After": String(seg), ...cors } }
  );
}

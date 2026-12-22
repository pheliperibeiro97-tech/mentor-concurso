// Frente 73, E10 (M4): os subitens do tópico do edital. Puro: entra tópico, sai lista; nada de estado.
//
// O nome do tópico do edital já traz as partes: «(2) Pessoas naturais · Direitos da personalidade · … ·
// LGPD». O corte local em « · » e «; » resolve quase todo o edital sem IA, e os subitens aparecem
// sozinhos (decisão do usuário, 22/12): ninguém precisa cadastrar nada.
//
// Enquanto o usuário não marca nada, os subitens são DERIVADOS do nome e não ficam gravados (nenhuma
// migração; renomear o tópico refaz a lista). Ao marcar o primeiro, a lista inteira é gravada em
// `topico.subitens` ({ id, nome, feito, feitoEm }) e daí em diante renomear o tópico não mexe nela.
//
// O id é determinístico (hash de topicoId + nome normalizado): dois aparelhos que gravam a mesma lista
// geram os mesmos ids, e a mesclagem do sync (item a item, por id) junta sem duplicar (R2-13).

// Separadores do edital: « · » (o meio-ponto com espaços) e «; ».
const RX_SEP = /\s+·\s+|;\s+/;

export function normSubitem(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// FNV-1a de 32 bits com duas sementes: 64 bits em base 36, curto e sem colisão prática por tópico.
function fnv(s, h) {
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
export function idSubitem(topicoId, nome) {
  const k = `${topicoId}|${normSubitem(nome)}`;
  return "sub_" + fnv(k, 2166136261).toString(36) + fnv(k, 3735928559).toString(36);
}

// As partes do nome, sem repetir; menos de duas partes = o nome é um assunto só.
export function partesDoNome(nome) {
  const vistos = new Set();
  const partes = [];
  String(nome || "").split(RX_SEP).forEach((p, i) => {
    let s = p.replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "").trim();
    // A numeração do item do edital («(2) », «2. ») fica no nome da linha, não no 1º subitem.
    if (i === 0) s = s.replace(/^\(?\d{1,3}(?:\.\d{1,3})*[).]?\s+(?=\S)/, "") || s;
    const k = normSubitem(s);
    if (!k || vistos.has(k)) return;
    vistos.add(k); partes.push(s);
  });
  return partes.length >= 2 ? partes : [];
}

// A lista em uso: a gravada (marcada pelo usuário ou dividida pelo Mentor) ou a derivada do nome.
export function subitensDe(t) {
  if (!t) return [];
  if (Array.isArray(t.subitens) && t.subitens.length) return t.subitens;
  return partesDoNome(t.nome).map((nome) => ({ id: idSubitem(t.id, nome), nome, feito: false }));
}

// { feitos, total } ou null quando o tópico não tem subitens.
export function progressoSubitens(t) {
  const l = subitensDe(t);
  if (l.length < 2) return null;
  return { feitos: l.filter((s) => s.feito).length, total: l.length };
}

// O nome na linha: com subitens tirados do nome, só a primeira parte (o nome inteiro fica no balão e
// no dossiê). O nome do tópico NÃO muda: o casamento por nome e os sinônimos dependem dele.
export function nomeNaLinha(t) {
  const nome = (t && t.nome) || "";
  return partesDoNome(nome).length ? nome.split(RX_SEP)[0].replace(/\s+/g, " ").trim() : nome;
}

// Um subitem como fica gravado. `feito` só aparece quando é verdadeiro (campo ausente vale «não»): se
// a lista gravasse `feito: false` em todos, dois aparelhos marcando itens diferentes pela primeira vez
// entrariam em conflito em cada item, e o mais recente apagaria o feito do outro.
function gravado({ id, nome, feito, feitoEm, origem }) {
  const c = { id, nome };
  if (feito) { c.feito = true; if (feitoEm) c.feitoEm = feitoEm; }
  if (origem) c.origem = origem;
  return c;
}
// A lista nova depois de marcar ou desmarcar um subitem (grava a lista inteira).
export function marcarNaLista(t, subId, feito, agora) {
  return subitensDe(t).map((s) => gravado(s.id === subId ? { ...s, feito: !!feito, feitoEm: feito ? agora : undefined } : s));
}
export { gravado as subitemGravado };

// Unificar dois tópicos (o de origem some, o de destino fica): soma as listas sem repetir pelo nome,
// com o id refeito para o destino; feito em qualquer um dos dois vale feito.
export function unirSubitens(destino, origem) {
  const a = subitensDe(destino), b = subitensDe(origem);
  if (!b.length) return a.length && Array.isArray(destino.subitens) ? destino.subitens : null;
  const porNome = new Map();
  for (const s of [...a, ...b]) {
    const k = normSubitem(s.nome);
    const ja = porNome.get(k);
    if (!ja) { porNome.set(k, { ...s, id: idSubitem(destino.id, s.nome) }); continue; }
    if (s.feito && !ja.feito) { ja.feito = true; ja.feitoEm = s.feitoEm; }
  }
  return [...porNome.values()].map(gravado);
}

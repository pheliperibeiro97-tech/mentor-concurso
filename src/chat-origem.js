// Frente 63 (C9): de onde veio a resposta do Mentor, gravado junto da fala do bot, para o rodapé
// voltar quando a conversa é reaberta (antes, a conversa reaberta perdia o rodapé inteiro).
// Guarda só o essencial: o modo e até 5 fontes (título até 100 caracteres, id e página); o TEXTO
// dos trechos não é gravado (ocuparia o histórico e a nuvem, e o material pode mudar).
// `tipo` vai junto do título: é o que escolhe o rótulo («Material diz», «Seu resumo») e o botão «abrir».
export const MAX_FONTES_ORIGEM = 5, MAX_TITULO_ORIGEM = 100;
const MODOS = new Set(["material", "geral", "esclarecimento", "web"]);

// Auditoria R2 (L-N4): a resposta com busca na web grava o modo «web» e até 5 links (só https), para a conversa
// reaberta mostrar o mesmo rodapé da resposta ao vivo (antes voltava como «Conhecimento geral», sem os links).
export function origemDaResposta({ esclarecimento = false, soGeral = false, res = [], web = null } = {}) {
  const lista = Array.isArray(res) ? res : [];
  const modo = esclarecimento ? "esclarecimento" : web ? "web" : lista.length && !soGeral ? "material" : "geral";
  const fontes = esclarecimento ? [] : lista.slice(0, MAX_FONTES_ORIGEM).map(fonteDaOrigem);
  return modo === "web" ? { modo, fontes, web: linksWeb(web) } : { modo, fontes };
}
function linksWeb(web) {
  return (Array.isArray(web) ? web : [])
    .filter((w) => w && /^https:\/\//i.test(String(w.uri || "")))
    .slice(0, MAX_FONTES_ORIGEM)
    .map((w) => ({ titulo: String(w.titulo || w.uri).replace(/\s+/g, " ").trim().slice(0, MAX_TITULO_ORIGEM), uri: String(w.uri).slice(0, 500) }));
}

function fonteDaOrigem(r) {
  const titulo = String((r && (r.titulo || r.origem)) || "").replace(/\s+/g, " ").trim().slice(0, MAX_TITULO_ORIGEM);
  // Só id em texto e página em número (o que vier de outra versão ou da nuvem com outra forma vira null).
  const pag = r && Number.isFinite(Number(r.pagina)) && r.pagina !== null && r.pagina !== "" ? Number(r.pagina) : null;
  const id = r && typeof r.fonteId === "string" && r.fonteId ? r.fonteId.slice(0, 80) : null;
  return { tipo: typeof (r && r.tipo) === "string" ? r.tipo.slice(0, 20) : "", titulo, fonteId: id, pagina: pag };
}

// Saneia o que vier do disco ou da nuvem (outro aparelho, versão antiga): nunca confia na forma.
export function origemValida(o) {
  if (!o || typeof o !== "object" || !MODOS.has(o.modo)) return null;
  const fontes = Array.isArray(o.fontes) ? o.fontes.slice(0, MAX_FONTES_ORIGEM).filter((f) => f && typeof f === "object").map(fonteDaOrigem) : [];
  return o.modo === "web" ? { modo: o.modo, fontes, web: linksWeb(o.web) } : { modo: o.modo, fontes };
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// A frase «Baseei-me em …» do rodapé, a mesma para a resposta nova e para a reaberta.
export function descricaoApoio(lista) {
  const conta = (f) => lista.filter(f).length;
  const nMaterial = conta((r) => r.tipo === "material" || r.tipo === "resumo");
  const nAnexo = conta((r) => r.tipo === "anexo");
  const nAula = conta((r) => r.tipo === "aula");
  const nItens = conta((r) => r.tipo === "item");
  const nGuia = conta((r) => r.tipo === "guia");
  return [
    nAnexo ? `<b>${plural(nAnexo, "trecho", "trechos")} dos arquivos anexados</b>` : "",
    nMaterial ? `<b>${plural(nMaterial, "trecho", "trechos")} do seu material</b>` : "",
    nAula ? `<b>${plural(nAula, "trecho", "trechos")} de aula gravada</b> (fala do professor, transcrita por máquina)` : "",
    nItens ? `<b>${plural(nItens, "item", "itens")} do seu estudo</b> (questões, flashcards, lei seca)` : "",
    nGuia ? `<b>o guia do app</b>` : "",
  ].filter(Boolean).join(", ");
}

// REGISTRO DE ATIVIDADE do aparelho (Onda 3, 29/11/2026): o que foi LIDO e quando.
//
// Por que existe: o registro de sessão de um toque propõe "Aula 15, págs. 12 a 31" a partir do
// que de fato aconteceu, em vez de perguntar. Para isso o app precisa lembrar as páginas abertas
// durante a sessão.
//
// Fica no localStorage, FORA do estado: é rastro passageiro deste aparelho (2 dias, 400 eventos),
// não dado de estudo — não sincroniza, não pesa no cofre, não aparece no backup.
// Limite honesto: o leitor de PDF NATIVO do navegador/sistema não conta as páginas viradas; só se
// registra a página em que ele foi aberto.

const CHAVE = "mentor-atividade";
const MAX = 400;
const JANELA_MS = 2 * 86400000;
const arm = () => (typeof localStorage !== "undefined" ? localStorage : null);

function ler() {
  try { return JSON.parse((arm() && arm().getItem(CHAVE)) || "[]") || []; } catch (_) { return []; }
}

// evento: { tipo: "leitura", titulo, pagina, docId? }
export function registrarAtividade(evento, agora = Date.now()) {
  try {
    const a = arm();
    if (!a || !evento || !evento.tipo) return;
    const lista = ler();
    const ult = lista[lista.length - 1];
    // A mesma página de novo (re-render, zoom) não é atividade nova.
    if (ult && ult.tipo === evento.tipo && ult.titulo === evento.titulo && ult.pagina === evento.pagina) return;
    lista.push({ ...evento, em: agora });
    const corte = agora - JANELA_MS;
    a.setItem(CHAVE, JSON.stringify(lista.filter((x) => x.em >= corte).slice(-MAX)));
  } catch (_) { /* rastro é acessório: nunca pode quebrar a leitura */ }
}

export function atividadesDesde(ms) {
  return ler().filter((x) => x.em >= ms);
}

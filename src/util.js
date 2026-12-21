// Utilitários puros (datas, ids, formatação).
import { textoDaExplicacao } from "./explicacao-ia.js";

// Fase 2 — traduz QUALQUER erro de IA para uma frase humana, em 1ª pessoa (voz do
// Mentor), com a ação que resolve. Fim dos dois extremos: "Não deu certo agora"
// (genérico inútil) e "Gemini 429: You exceeded..." (jargão cru na cara do usuário).
// Chave recusada pelo provedor: tentar de novo não adianta, é preciso trocar a chave.
export function chaveRecusada(e) {
  const status = e && e.status;
  const msg = (e && e.message) || "";
  return status === 401 || status === 403 || /api.?key (not valid|expired|invalid)|API_KEY_INVALID|invalid api.?key/i.test(msg);
}
export function humanizarErroIA(e) {
  const status = e && e.status;
  const code = e && e.code;
  const msg = (e && e.message) || "";
  // Mensagens já escritas para o aluno (o orquestrador de cota escreve as de COTA_DIA e COTA_MINUTO
  // depois de esperar o minuto e passar pelas outras chaves e modelos).
  if (code === "GERACAO_EM_CURSO" || code === "SEM_TEXTO" || code === "COTA_DIA" || code === "COTA_MINUTO" || code === "WEB_INDISPONIVEL") return msg;
  if (status === 429 || /quota|resource.?exhausted/i.test(msg))
    return "A IA está no limite de uso do Google agora. Esperei e tentei as outras opções; peça de novo daqui a um minuto.";
  if (status === 401 || status === 403)
    return "A chave de IA foi recusada. Confira a chave em Configurações → IA (use o botão Testar conexão).";
  // O Gemini responde chave inválida com 400 e mensagem em inglês («API key not valid»).
  if (chaveRecusada(e))
    return "A chave do Gemini não foi aceita (inválida ou expirada). Confira a chave em Configurações → IA (use o botão Testar conexão).";
  if (status === 404)
    return "A IA não respondeu para a sua chave. Confira a chave em Configurações → IA (use o botão Testar conexão).";
  if (status >= 500)
    return "O serviço de IA do Google ficou fora do ar em todas as opções, mesmo depois de eu insistir por mais de um minuto. Espere alguns minutos e peça de novo.";
  if (code === "TIMEOUT" || /demorou demais|timeout|abort/i.test(msg))
    return "A IA demorou demais em todas as opções, mesmo depois de eu insistir por mais de um minuto. Peça de novo daqui a alguns minutos.";
  if (code === "FORMATO_IA")
    return "A IA respondeu fora do formato em todas as opções, mesmo depois de eu tentar de novo. Peça de novo daqui a pouco.";
  if (code === "NETWORK" || /falha de conexão|failed to fetch|network/i.test(msg))
    return "Não consegui falar com a IA: parece problema de conexão. Confira a internet e tente de novo.";
  if (code === "IA_OFFLINE" || /nenhuma ia|ia não configurada/i.test(msg))
    return "Nenhuma IA conectada ainda. Conecte uma chave grátis do Gemini em Configurações → IA (leva ~2 minutos).";
  return "Não consegui concluir agora" + (msg && !/gemini-|gpt-|claude-|models\//i.test(msg) ? ` (${String(msg).slice(0, 140)})` : "") + ". Tente de novo em instantes.";
}

// Onda 5 (§7, princípio 5): o erro veio da IA (rede, cota, chave, serviço)? Então a mensagem certa é a do motivo
// real, com o que o aluno pode fazer, e não um «Não consegui agora. Tente de novo» fixo de cada tela.
const CODIGOS_IA = new Set(["TIMEOUT", "NETWORK", "IA_OFFLINE", "COTA_DIA", "COTA_MINUTO", "WEB_INDISPONIVEL", "FORMATO_IA"]);
export function ehErroDaIA(e) {
  if (!e) return false;
  if (typeof e.status === "number" && e.status >= 400) return true;
  if (CODIGOS_IA.has(e.code)) return true;
  return chaveRecusada(e) || /failed to fetch|falha de conexão|quota|resource.?exhausted/i.test(e.message || "");
}
// Texto do erro para a tela: o motivo real quando a falha é da IA; senão, o texto que a tela escreveu.
export function msgErro(e, padrao) {
  return ehErroDaIA(e) ? humanizarErroIA(e) : padrao;
}

let _idCounter = 0;
export function uid(prefix = "id") {
  _idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${_idCounter.toString(36)}`;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

// Data LOCAL no formato yyyy-mm-dd (sem conversão para UTC — evita erro de fuso).
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function nowISO() {
  return new Date().toISOString();
}

// Dia do CALENDÁRIO LOCAL (yyyy-mm-dd) de um carimbo de tempo guardado.
//
// Sessões e tentativas são gravadas com `nowISO()`, que é UTC. Onze lugares do app faziam
// `s.data.slice(0, 10)` para saber "de que dia é isto", o que devolve o dia em UTC. No fuso de
// Brasília, tudo que acontece depois das 21h já está no dia seguinte em UTC: o contador de
// "hoje" zerava no meio da noite de estudo, e o que fora estudado à tarde sumia dele.
//
// `slice` é rápido e errado; isto converte de verdade. Aceita também um `yyyy-mm-dd` puro
// (devolve ele mesmo) e datas gravadas como `yyyy-mm-ddT12:00:00.000Z`, que é como o app
// guarda a data escolhida à mão: meio-dia em UTC cai no mesmo dia em qualquer fuso das
// Américas, então a ida e a volta batem.
export function diaLocal(carimbo) {
  if (!carimbo) return "";
  const txt = String(carimbo);
  if (/^\d{4}-\d{2}-\d{2}$/.test(txt)) return txt; // já é dia puro
  // DATA ESCOLHIDA À MÃO. O app grava `yyyy-mm-ddT12:00:00.000Z` quando o aluno escolhe o dia
  // no calendário: meio-dia em UTC foi escolhido justamente para o dia não escorregar. Aqui ele
  // é devolvido literal, sem passar pelo fuso. Converter faria a escolha do aluno virar outro
  // dia em UTC+12/+13, e o `<input type="date">` do histórico deixaria de bater na ida e volta.
  const escolhida = txt.match(/^(\d{4}-\d{2}-\d{2})T12:00:00\.000Z$/);
  if (escolhida) return escolhida[1];
  const d = new Date(txt);
  if (Number.isNaN(d.getTime())) return txt.slice(0, 10); // carimbo estranho: não piora
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDays(isoDate, days) {
  const [y, m, dd] = isoDate.slice(0, 10).split("-").map(Number);
  const d = new Date(y, m - 1, dd);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// Diferença em dias (b - a), datas ISO yyyy-mm-dd. Usa UTC só para o cálculo.
export function daysBetween(a, b) {
  const [ay, am, ad] = a.slice(0, 10).split("-").map(Number);
  const [by, bm, bd] = b.slice(0, 10).split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

// Dia da semana de uma data ISO (convenção nativa do JS: 0=Dom, 1=Seg ... 6=Sáb).
export function weekdayISO(iso) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

// Segunda-feira da semana que contém a data ISO (semana Seg→Dom).
export function inicioSemanaISO(iso) {
  const offset = (weekdayISO(iso) + 6) % 7; // dias desde a última segunda
  return addDays(iso, -offset);
}

// Rótulos dos dias da semana, alinhados à convenção getDay() (0=Dom ... 6=Sáb).
export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const DIAS_SEMANA_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// REGRA CANÔNICA de tempo do app: < 60 min → "X min"; ≥ 60 min → "HhMM".
// (O cronômetro ao vivo usa fmtMMSS à parte.) Centralizado aqui para que TODAS as
// telas exibam o mesmo formato.
export function fmtMin(min) {
  min = Math.max(0, Math.round(min));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}min`;
}
// Segundos → mesma regra (arredonda para minutos).
export function fmtTempo(seg) {
  return fmtMin(Math.round((seg || 0) / 60));
}
// Alias mantido por compatibilidade (idêntico a fmtTempo).
export function fmtTempoCurto(seg) {
  return fmtTempo(seg);
}

export function fmtMMSS(seg) {
  seg = Math.max(0, Math.round(seg));
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Carimbo com hora (nowISO, UTC) vira o dia LOCAL: «importado em» de um material trazido às
// 22h não pode dizer o dia seguinte. `yyyy-mm-dd` puro e data escolhida à mão passam iguais.
export function fmtData(iso) {
  if (!iso) return "";
  const [y, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}/${y}`;
}

// Motivos de erro (Caderno de Erros + correção de questões). Centralizado aqui
// para que as duas telas nunca divirjam. Cada motivo mapeia uma ação corretiva:
// Não sabia→estudar · Esqueci→revisar · Interpretação→ler melhor · Distração→atenção.
export const MOTIVOS_ERRO = ["Não sabia", "Esqueci", "Interpretação", "Distração/Pegadinha"];

// A leitura de cada motivo — o que o padrão SIGNIFICA para o estudo. Estava só no
// comentário acima; virou dado porque o Caderno de Erros passou a escrever a conclusão
// em texto ("o problema é leitura, não conteúdo") e ela não pode divergir da lista.
export const LEITURA_MOTIVO = {
  "Não sabia": "falta base: o caminho é estudar o conteúdo, não fazer mais questões",
  Esqueci: "a base existe e não fixou: o caminho é revisão espaçada, não reestudo",
  Interpretação: "o problema é leitura de enunciado, não conteúdo",
  "Distração/Pegadinha": "o problema é atenção na hora da prova, não conteúdo",
};

export function pct(num, den) {
  if (!den) return 0;
  return Math.round((num / den) * 100);
}

// Endereço que pode ir num href: só http, https e mailto (Onda 4). Links vindos da IA, de
// fontes da busca ou digitados pelo usuário passam por aqui: `javascript:` e `data:` num
// href executam código ou abrem conteúdo arbitrário ao clicar. Devolve null se não serve.
export function urlSegura(valor) {
  const v = String(valor || "").trim();
  return /^(https?:|mailto:)/i.test(v) ? v : null;
}

// Frente 66 (D-66a-q): a correção da IA cita trechos entre «», e o usuário pediu aspas comuns. Troca SÓ na
// exibição (o texto salvo não muda): « vira “ e » vira ”, sem o espaço de dentro. Vale para pares, aninhados
// e sinais sem par.
export function aspasDeExibicao(s) {
  if (s === null || s === undefined) return "";
  return String(s).replace(/«\s*/g, "“").replace(/\s*»/g, "”");
}

// Frente 68 (D-68b): nas Novidades, nome de item do app vai entre ** no texto do item e sai em negrito. Roda
// DEPOIS do esc, então só vira <b> o que o próprio changelog marcou.
export function negritoNovidade(s) {
  return String(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
}

// Escapa HTML para inserção segura em innerHTML.
export function esc(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Normaliza um comentário/explicação da IA: aceita string (legado ou comentário manual)
// OU objeto { resumido, detalhado }. Devolve TEXTO PLANO (impressão, verso de flashcard,
// exportações). Para exibição rica com os dois modos, use explicacaoIAHTML (ui.js).
// Frente 63 (C3): o complemento da IA (formato v2) continua identificado no texto corrido.
export function textoComentario(c) {
  return textoDaExplicacao(c);
}

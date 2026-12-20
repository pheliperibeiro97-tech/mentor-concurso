// Captura de erros + relatório de diagnóstico. Objetivo: quando algo der errado (na
// instalação ou durante o uso), o usuário gera um ARQUIVO com as informações técnicas
// (versão, sistema, últimos erros, contagens — SEM o conteúdo de estudo) e nos envia por
// e-mail para análise. Nada é enviado automaticamente; é sempre o usuário quem exporta.
import { backendName } from "./persistence.js";
import { registrarViolacaoCSP, lerRelatorioCSP } from "./csp-relatorio.js";

// Versão vem do package.json via `define` do Vite (vite.config.js) — fonte única, nunca
// mais desatualiza à mão. Fora do Vite (ex.: node --check) o global não existe → "dev".
export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
// E-mail de suporte ÚNICO do app (config.js e licenca.js importam daqui).
export const EMAIL_SUPORTE = "phelipe.ribeiro97@gmail.com";

const LS = "mentor_errlog_v1";
const MAX = 60;

function ler() {
  try {
    return JSON.parse(localStorage.getItem(LS)) || [];
  } catch (_) {
    return [];
  }
}
function gravar(arr) {
  try {
    localStorage.setItem(LS, JSON.stringify(arr.slice(-MAX)));
  } catch (_) {}
}

// Registra um erro no buffer (capado). origem: "error" | "promise" | "app".
// Tira a chave de API de qualquer texto antes de ele ser guardado. Este log é EXPORTADO: o
// usuário anexa o arquivo num e-mail de suporte. A chave não viaja mais na URL das chamadas
// (foi para o cabeçalho), mas um stack trace pode carregar uma URL montada em qualquer lugar,
// e o custo de conferir é zero. Três formas: `?key=...`, o prefixo `AIza` das chaves Google e o
// formato novo do AI Studio (`AQ.` seguido do código), que o filtro antigo deixava passar.
const semChaveNoTexto = (t) =>
  String(t == null ? "" : t)
    .replace(/([?&]key=)[A-Za-z0-9_\-]{10,}/g, "$1<oculta>")
    .replace(/AIza[A-Za-z0-9_\-]{20,}/g, "<chave oculta>")
    .replace(/\bAQ\.[A-Za-z0-9_\-]{20,}/g, "<chave oculta>");

export function registrarErro(origem, msg, stack) {
  const arr = ler();
  arr.push({
    t: new Date().toISOString(),
    origem,
    msg: semChaveNoTexto(msg == null ? "(sem mensagem)" : msg).slice(0, 600),
    stack: stack ? semChaveNoTexto(stack).slice(0, 1200) : "",
  });
  gravar(arr);
}

// Liga a captura global de erros não tratados (chamar uma vez no boot).
export function iniciarCapturaErros() {
  window.addEventListener("securitypolicyviolation", registrarViolacaoCSP);
  window.addEventListener("error", (e) => registrarErro("error", e.message, e.error && e.error.stack));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    registrarErro("promise", (r && r.message) || r, r && r.stack);
  });
}

// Monta o texto do relatório (JSON legível). Só metadados + erros; nunca o conteúdo.
export function montarRelatorio(store) {
  let cont = {};
  try {
    const st = store.get();
    cont = {
      disciplinas: (st.disciplinas || []).length,
      topicos: (st.topicos || []).length,
      materiais: (st.documentos || []).length,
      flashcards: (st.flashcards || []).length,
      questoes: (st.questoes || []).length,
      sessoes: (st.sessoes || []).length,
      tema: st.config && st.config.tema ? st.config.tema : "claro",
      iaProvedor: st.config ? st.config.iaProvider || "offline" : "offline",
      cargo: st.concurso ? st.concurso.cargo : "",
      banca: st.concurso ? st.concurso.banca : "",
    };
  } catch (_) {
    cont = { erro_ao_ler_estado: true };
  }
  const rel = {
    app: "Mentor Concurso",
    versao: APP_VERSION,
    gerado_em: new Date().toISOString(),
    armazenamento: (() => { try { return backendName(); } catch (_) { return "?"; } })(),
    navegador: navigator.userAgent,
    plataforma: navigator.platform,
    idioma: navigator.language,
    tela: `${window.screen ? window.screen.width : "?"}x${window.screen ? window.screen.height : "?"}`,
    resumo: cont,
    erros: ler(),
    csp: lerRelatorioCSP(), // avisos da política de segurança (Onda 4); vazio = nada a bloquear
  };
  return JSON.stringify(rel, null, 2);
}

// Gera e BAIXA o arquivo de diagnóstico. Devolve o nome do arquivo.
// Compartilhamento NATIVO do diagnóstico (celular): baixar um arquivo e pedir que o usuário
// "anexe da pasta Downloads" é um fluxo de computador — no telefone, achar o arquivo baixado
// e anexá-lo num e-mail é penoso. Aqui o próprio SO abre a folha de compartilhamento com o
// arquivo pronto. Devolve true se compartilhou; false = o chamador segue com o download.
export async function compartilharRelatorio(store) {
  try {
    if (typeof navigator === "undefined" || !navigator.canShare || !navigator.share) return false;
    const nome = `mentor-diagnostico-${new Date().toISOString().slice(0, 10)}.json`;
    const arquivo = new File([montarRelatorio(store)], nome, { type: "application/json" });
    if (!navigator.canShare({ files: [arquivo] })) return false;
    await navigator.share({ files: [arquivo], title: "Diagnóstico: Mentor Concurso" });
    return true;
  } catch (_) {
    return false; // usuário cancelou ou o SO recusou: cai no download normal
  }
}

export function baixarRelatorio(store) {
  const txt = montarRelatorio(store);
  const nome = `mentor-diagnostico-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([txt], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return nome;
}

// Limpa o histórico de erros (após enviar, se quiser).
export function limparErros() {
  try {
    localStorage.removeItem(LS);
  } catch (_) {}
}

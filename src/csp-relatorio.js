// RELATÓRIO DA CSP (Onda 4, 29/11/2026).
//
// A política de segurança da web (public/_headers) entra primeiro em modo SÓ-RELATÓRIO: o
// navegador não bloqueia nada, só avisa o que BLOQUEARIA. Cada aviso fica guardado neste
// aparelho, agregado por diretiva e origem — nunca o caminho, porque o endereço do cofre leva
// o id —, e vai junto no relatório de diagnóstico (Configurações › Dados). Nada é enviado
// sozinho. Depois de uma semana de uso sem aviso legítimo, a política passa a valer.

const LS_CSP = "mentor_csp_v1";
const MAX_CHAVES = 40;

export function origemDoBloqueio(uri) {
  const u = String(uri || "");
  if (/^https?:/i.test(u)) { try { return new URL(u).origin; } catch (_) { return "url-invalida"; } }
  return u.split(/[:/]/)[0] || "(vazio)"; // "inline", "eval", "data", "blob"…
}

export function lerRelatorioCSP() {
  try { return JSON.parse(localStorage.getItem(LS_CSP)) || {}; } catch (_) { return {}; }
}

export function registrarViolacaoCSP(e) {
  const chave = `${e.effectiveDirective || e.violatedDirective || "?"} ${origemDoBloqueio(e.blockedURI)}`;
  const rel = lerRelatorioCSP();
  const agora = new Date().toISOString();
  const r = rel[chave] || { n: 0, primeiro: agora, modo: e.disposition || "" };
  r.n++;
  r.ultimo = agora;
  r.onde = origemDoBloqueio(e.sourceFile) + (e.lineNumber ? ":" + e.lineNumber : "");
  rel[chave] = r;
  const chaves = Object.keys(rel);
  if (chaves.length > MAX_CHAVES) delete rel[chaves[0]];
  try { localStorage.setItem(LS_CSP, JSON.stringify(rel)); } catch (_) {}
}

export function limparRelatorioCSP() {
  try { localStorage.removeItem(LS_CSP); } catch (_) {}
}

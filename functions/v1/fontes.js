// FONTES OFICIAIS PARA A WEB (30/11/2026).
//
// No app desktop, o plugin HTTP do Tauri busca o Planalto e os informativos do STF/STJ direto
// (sem CORS). No navegador, esses sites não liberam CORS; esta função faz a mesma busca do lado do
// servidor e devolve o corpo como veio (bytes + content-type, para o app decodificar o charset).
//
// Não é um proxy aberto: só GET, só HTTPS e só os domínios abaixo. Resposta guardada no cache da
// borda por 30 min, o que também mantém a frequência de consulta aos tribunais baixa.
const HOSTS = new Set([
  "www.planalto.gov.br", "planalto.gov.br",
  "processo.stj.jus.br", "ww2.stj.jus.br", "www.stj.jus.br", "scon.stj.jus.br",
  "www.stf.jus.br", "portal.stf.jus.br",
  "www.al.sp.gov.br", "esaj.tjsp.jus.br", "www.tjsp.jus.br", "api.tjsp.jus.br", // leis de SP e normas do TJSP (F76)
]);

const permitida = (u) => u.protocol === "https:" && !u.port && HOSTS.has(u.hostname);
const erro = (status, msg) => new Response(msg, {
  status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
});

export async function onRequestGet(context) {
  const alvo = new URL(context.request.url).searchParams.get("u") || "";
  let u;
  try { u = new URL(alvo); } catch { return erro(400, "Endereço inválido."); }
  if (!permitida(u)) return erro(403, "Fonte não permitida.");

  let r;
  try {
    r = await fetch(u.toString(), {
      headers: { "User-Agent": "Mozilla/5.0 (MentorConcurso; estudo pessoal)", Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
      redirect: "follow",
      cf: { cacheTtl: 1800, cacheEverything: true },
    });
  } catch {
    return erro(502, "Não consegui acessar a fonte.");
  }
  // O destino final do redirecionamento também tem de ser permitido.
  if (r.url) { let fim = null; try { fim = new URL(r.url); } catch { /* recusa abaixo */ } if (!fim || !permitida(fim)) return erro(403, "Fonte não permitida."); }
  return new Response(r.body, {
    status: r.status,
    headers: {
      "Content-Type": r.headers.get("content-type") || "text/html",
      "Cache-Control": "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
      // Aberta direto no navegador, a página de terceiros não roda na origem do app; o fetch do app não muda.
      "Content-Security-Policy": "sandbox; default-src 'none'",
    },
  });
}

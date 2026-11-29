// SÓ O ENDEREÇO DE PRODUÇÃO SERVE O APP (Onda 4, 29/11/2026).
//
// O Cloudflare Access protege `mentor-concurso.pages.dev`, mas cada publicação também ganha um
// endereço próprio (`<hash>.mentor-concurso.pages.dev`) e as branches ganham pré-visualizações.
// Esses endereços ficavam FORA do Access: qualquer um com o link abria o app. Ajustar a política
// do Access exige o painel; isto resolve no próprio código, sem depender dele: fora da produção
// (e do teste local), a resposta é 404 — para as páginas e também para o cofre.
const PERMITIDOS = new Set(["mentor-concurso.pages.dev", "localhost", "127.0.0.1"]);

export async function onRequest(context) {
  const host = new URL(context.request.url).hostname;
  if (PERMITIDOS.has(host)) return context.next();
  return new Response("Não encontrado.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

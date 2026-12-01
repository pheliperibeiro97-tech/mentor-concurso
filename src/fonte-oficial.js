// Buscar uma FONTE OFICIAL (Planalto, STF, STJ) — informativos, Jurisprudência em Teses e a letra
// da lei (02/12/2026).
//  - app de computador: comando `buscar_fonte` do Tauri. O plugin HTTP põe o cabeçalho Origin
//    em toda requisição, e o firewall do STJ responde a ele com uma página falsa de «não
//    encontrada» (o STF passava, o STJ não);
//  - navegador: a função /v1/fontes do próprio site (os tribunais não liberam CORS).
// Devolve um objeto no formato do Response que o resto do código usa: ok, status,
// headers.get("content-type") e arrayBuffer().
const ehApp = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);

export async function buscarFonteOficial(url) {
  if (ehApp()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const bruto = await invoke("buscar_fonte", { url });
    const bytes = new Uint8Array(bruto instanceof ArrayBuffer ? bruto : bruto.buffer || bruto);
    // «status\ncontent-type\n» + corpo
    const n1 = bytes.indexOf(10);
    const n2 = bytes.indexOf(10, n1 + 1);
    const cab = new TextDecoder("latin1");
    const status = parseInt(cab.decode(bytes.slice(0, n1)), 10) || 0;
    const tipo = cab.decode(bytes.slice(n1 + 1, n2));
    const corpo = bytes.slice(n2 + 1);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (k) => (String(k).toLowerCase() === "content-type" ? tipo : null) },
      arrayBuffer: async () => corpo.buffer,
      text: async () => new TextDecoder().decode(corpo),
    };
  }
  return fetch("/v1/fontes?u=" + encodeURIComponent(url));
}

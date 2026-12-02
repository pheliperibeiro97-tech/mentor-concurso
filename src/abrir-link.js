// Abrir endereços da internet (02/12/2026). No navegador, uma aba nova; no app de computador, o
// navegador padrão pelo comando `abrir_link` do Tauri — lá, <a target="_blank"> não fazia nada
// (o «site ↗» dos informativos, links dentro das notas…).
const ehApp = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);

export async function abrirLinkExterno(url) {
  const u = String(url || "").trim();
  if (!/^https?:\/\//i.test(u)) return false;
  if (ehApp()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("abrir_link", { url: u });
      return true;
    } catch (_) {
      return false;
    }
  }
  const w = window.open(u, "_blank", "noopener,noreferrer");
  return !!w || true;
}

// No app: todo clique em link para fora do app vai para o navegador padrão. Na versão web
// (v0.24l): links escritos nas páginas (Caderno e leitura dos resumos) abrem numa aba nova,
// sem tirar a pessoa do app.
export function ligarLinksExternos() {
  document.addEventListener("click", (e) => {
    const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    if (!ehApp() && !a.closest(".resumo-corpo, .rt-editor, .cad-editor")) return;
    const href = a.getAttribute("href") || "";
    if (!/^https?:\/\//i.test(href)) return;
    try { if (new URL(href).origin === location.origin) return; } catch (_) { return; }
    e.preventDefault();
    abrirLinkExterno(href).then((ok) => {
      if (!ok) import("./ui.js").then(({ toast }) => toast("Não consegui abrir o navegador. Copie o endereço: " + href, "erro", { duracao: 8000 }));
    });
  }, true);
}

// Renderizador de markdown leve do app (antes em ui.js, que o reexporta). Fica num módulo próprio, sem
// dependência de tela, para ser testado no Node (dev/teste-chat-complemento.mjs). Escapa tudo antes.
import { esc } from "./util.js";

export function md(t) {
  const inline = (s) => s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+?)\*\*/g, "<b>$1</b>")
    .replace(/(?<![*\w])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![*\w])/g, "<i>$1</i>");
  const linhas = esc(t || "").split(/\n/);
  let out = "", emUl = false, emOl = false;
  const fecha = () => { if (emUl) { out += "</ul>"; emUl = false; } if (emOl) { out += "</ol>"; emOl = false; } };
  for (const ln of linhas) {
    const h = ln.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
    if (h) { fecha(); out += `<div class="md-h md-h${h[1].length}">${inline(h[2])}</div>`; continue; }
    if (/^\s*(?:[-•*])\s+/.test(ln)) { if (!emUl) { fecha(); out += "<ul>"; emUl = true; } out += "<li>" + inline(ln.replace(/^\s*(?:[-•*])\s+/, "")) + "</li>"; continue; }
    const ol = ln.match(/^\s*(\d+)[.)]\s+(.+)$/);
    if (ol) { if (!emOl) { fecha(); out += "<ol>"; emOl = true; } out += "<li>" + inline(ol[2]) + "</li>"; continue; }
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(ln)) { fecha(); out += "<hr>"; continue; }
    fecha();
    if (!ln.trim()) continue;
    out += inline(ln) + "<br>";
  }
  fecha();
  return out;
}

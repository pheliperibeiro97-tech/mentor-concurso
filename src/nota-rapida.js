// NOTA RÁPIDA DE QUALQUER TELA (Onda 6, 29/11/2026).
//
// Alt+N (ou "Nota rápida" na paleta Ctrl+K) abre uma janela pequena: você escreve, o Mentor
// propõe o tópico pelo texto (o mesmo componente dos outros formulários, classificacao-ui.js)
// e a nota vai para um caderno — por padrão, a Caixa de entrada. A nota é um resumo: aparece em
// Resumos, no Dossiê do tópico, na busca e no chat.
// Por que Alt+N: Ctrl+Shift+N é reservado pelos navegadores (janela anônima) e não chega ao app.

import { esc } from "./util.js";
import { icone } from "./icones.js";
import { toast, prenderFoco, fecharAnimado } from "./ui.js";

let aberta = false;

export function opcoesCadernos(cadernos, selecionado) {
  const filhos = (pai) => cadernos.filter((c) => (c.paiId || null) === pai).sort((a, b) => (a.entrada ? -1 : b.entrada ? 1 : a.nome.localeCompare(b.nome)));
  const out = [];
  const andar = (pai, nivel) => { for (const c of filhos(pai)) { out.push(`<option value="${esc(c.id)}"${c.id === selecionado ? " selected" : ""}>${"  ".repeat(nivel)}${esc(c.nome)}</option>`); andar(c.id, nivel + 1); } };
  andar(null, 0);
  return out.join("");
}

export function abrirNotaRapida(app, { topicoId = null } = {}) {
  if (aberta) return;
  aberta = true;
  const { store } = app;
  const entrada = store.garantirCaixaEntrada();
  const st = store.get();
  const ultimo = st.config.notaRapidaCaderno && store.cadernos().some((c) => c.id === st.config.notaRapidaCaderno) ? st.config.notaRapidaCaderno : entrada.id;
  const opcTop = st.topicos.map((t) => `<option value="${esc(t.id)}"${t.id === topicoId ? " selected" : ""}>${esc(t.nome)}</option>`).join("");
  const ov = document.createElement("div");
  ov.className = "modal-overlay";
  ov.innerHTML = `
    <div class="modal nota-rapida" role="dialog" aria-modal="true" aria-labelledby="nota-titulo">
      <p class="modal-msg" id="nota-titulo">${icone("notebook-pen")} <b>Nota rápida</b> <span class="muted small">: a 1ª linha vira o título</span></p>
      <div class="mm-corpo">
      <label class="sr-only" for="nota-texto">Texto da nota</label>
      <textarea id="nota-texto" class="num-input" rows="6" placeholder="Escreva a nota… (Ctrl+Enter guarda)" style="width:100%;box-sizing:border-box;resize:vertical;min-height:130px"></textarea>
      <label class="small" style="display:block;margin-top:6px">Tópico <select id="nota-top" class="input"><option value="">: sem tópico : </option>${opcTop}</select></label>
      <label class="small nota-cad">Caderno <select id="nota-caderno" class="input">${opcoesCadernos(store.cadernos(), ultimo)}</select></label>
      </div>
      <div class="modal-acoes">
        <button class="btn btn-ghost" data-c="cancel">Cancelar</button>
        <button class="btn btn-primary" data-c="ok">Guardar</button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const soltarFoco = prenderFoco(ov);
  const ta = ov.querySelector("#nota-texto");
  ta.focus();
  // Teclas no DOCUMENTO enquanto a janela está aberta: clicar numa sugestão de tópico redesenha
  // os botões e o foco sai da janela; o Ctrl+Enter tem de continuar guardando.
  const teclas = (e) => {
    if (e.key === "Escape") { e.preventDefault(); fechar(); }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); guardar(); }
  };
  const fechar = () => { aberta = false; document.removeEventListener("keydown", teclas, true); soltarFoco(); fecharAnimado(ov); };
  const guardar = () => {
    const texto = ta.value.trim();
    if (!texto) { toast("Escreva algo na nota.", "erro"); ta.focus(); return; }
    const cadernoId = ov.querySelector("#nota-caderno").value || null;
    const top = ov.querySelector("#nota-top").value || null;
    const r = store.addNotaRapida({ texto, topicoId: top, cadernoId, tela: app.rotaAtual || null });
    if (cadernoId && cadernoId !== st.config.notaRapidaCaderno) store.setConfig({ notaRapidaCaderno: cadernoId });
    fechar();
    const cad = store.cadernos().find((c) => c.id === (r && r.cadernoId));
    toast(`Nota guardada${cad ? ` em «${cad.nome}»` : ""}.`, "ok");
    if (app.rotaAtual === "resumos") app.refresh();
  };
  document.addEventListener("keydown", teclas, true);
  ov.addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]");
    if (!b && e.target !== ov) return;
    if (b && b.dataset.c === "ok") guardar();
    else fechar();
  });
}

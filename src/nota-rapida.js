// NOTA RÁPIDA DE QUALQUER TELA (Onda 6, 29/11/2026).
//
// Alt+N (ou "Nota rápida" na paleta Ctrl+K) abre uma janela pequena: você escreve, o Mentor
// propõe o tópico pelo texto (o mesmo componente dos outros formulários, classificacao-ui.js)
// e a nota vai para um caderno — por padrão, a Caixa de entrada. A nota é um resumo: aparece em
// Resumos, no Dossiê do tópico, na busca e no chat.
// Por que Alt+N: Ctrl+Shift+N é reservado pelos navegadores (janela anônima) e não chega ao app.

import { esc } from "./util.js";
import { icone } from "./icones.js";
import { toast, prenderFoco, fecharAnimado, escolher, campoEscolhaHTML } from "./ui.js";
import { leitorAberto } from "./leitor-estado.js";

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
  // F74 E3: aberta de dentro do leitor, a nota pode ficar com o material (a nota da página, D-74a) ou
  // ir para a página deste material no Caderno; «Página nova» é o caminho de sempre.
  const leitor = leitorAberto();
  const pagMat = leitor ? store.paginaCadernoDoMaterial(leitor.docId) : null;
  const rPagMat = pagMat ? st.resumos.find((r) => r.id === pagMat) : null;
  // D2 (usuário, 23/12/2026): com o leitor aberto, vale a última escolha feita no leitor; na primeira vez, a nota
  // fica com o material. Fora do leitor, «Página nova» (o caminho de sempre).
  const ultimo = st.config.notaRapidaDestinoLeitor;
  // Sugestão aceita pelo usuário (23/12/2026): com uma página do Caderno aberta (e o leitor fechado), «Nesta página»
  // acrescenta a nota ao fim dela, pelo próprio editor (que grava e não perde o que está sendo digitado).
  const edCad = !leitor && app.rotaAtual === "resumos" ? document.querySelector("[data-cad-editor][data-resumo-id]") : null;
  const rCad = edCad && edCad.isConnected ? st.resumos.find((r) => r.id === edCad.getAttribute("data-resumo-id")) : null;
  let destino = leitor
    ? (ultimo === "nova" || (ultimo === "pagmat" && rPagMat) ? ultimo : "material")
    : rCad ? (st.config.notaRapidaDestinoCaderno === "nova" ? "nova" : "estapag") : "nova";
  let cadernoId = st.config.notaRapidaCaderno && store.cadernos().some((c) => c.id === st.config.notaRapidaCaderno) ? st.config.notaRapidaCaderno : entrada.id;
  let topId = topicoId || "";
  const nomeCad = () => (store.cadernos().find((c) => c.id === cadernoId) || entrada).nome;
  const nomeTop = () => (st.topicos.find((t) => t.id === topId) || {}).nome || "Sem tópico";
  const ov = document.createElement("div");
  ov.className = "modal-overlay";
  const btnDest = (v, rot) => `<button type="button" data-dest="${v}" class="${destino === v ? "on" : ""}" aria-pressed="${destino === v}">${rot}</button>`;
  const destinosHTML = () => !leitor && !rCad ? "" : `<div class="seg seg-sm nota-destino" role="group" aria-label="Onde guardar a nota">
      ${leitor ? btnDest("material", `Nota da pág. ${leitor.pagina}`) : btnDest("estapag", "Nesta página")}
      ${leitor && rPagMat ? btnDest("pagmat", "Página do material") : ""}
      ${btnDest("nova", "Página nova")}
    </div>
    <p class="small muted nota-destino-ajuda">${destino === "material" ? `Fica com o material “${esc(leitor.titulo)}”, em Grifos e notas.` : destino === "pagmat" ? `Entra no fim de “${esc(rPagMat.titulo)}”, a página deste material no Caderno.` : destino === "estapag" ? `Entra no fim de “${esc(rCad.titulo || "Sem título")}”, a página aberta.` : "Vira uma página do Caderno (a 1ª linha é o título)."}</p>`;
  const camposHTML = () => destino !== "nova" ? "" : `<div class="nota-campos">
      <span class="small nota-campo-rot">Tópico</span>${campoEscolhaHTML({ acao: "nota-top", rotulo: "Tópico", texto: nomeTop() })}
      <span class="small nota-campo-rot">Caderno</span>${campoEscolhaHTML({ acao: "nota-cad", rotulo: "Caderno", texto: nomeCad() })}
    </div>`;
  ov.innerHTML = `
    <div class="modal nota-rapida" role="dialog" aria-modal="true" aria-labelledby="nota-titulo">
      <p class="modal-msg" id="nota-titulo">${icone("notebook-pen")} <b>Nota rápida</b> <span class="muted small nota-sub">${destino === "nova" ? ": a 1ª linha vira o título" : ""}</span></p>
      <div class="mm-corpo">
      <div class="nota-destino-area">${destinosHTML()}</div>
      <label class="sr-only" for="nota-texto">Texto da nota</label>
      <textarea id="nota-texto" class="num-input" rows="6" placeholder="Escreva a nota… (Ctrl+Enter guarda)" style="width:100%;box-sizing:border-box;resize:vertical;min-height:130px"></textarea>
      <div class="nota-campos-area">${camposHTML()}</div>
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
  const redesenhar = () => {
    ov.querySelector(".nota-destino-area").innerHTML = destinosHTML();
    ov.querySelector(".nota-campos-area").innerHTML = camposHTML();
    ov.querySelector(".nota-sub").textContent = destino === "nova" ? ": a 1ª linha vira o título" : "";
  };
  // Teclas no DOCUMENTO enquanto a janela está aberta: clicar numa sugestão de tópico redesenha
  // os botões e o foco sai da janela; o Ctrl+Enter tem de continuar guardando.
  let escolhendo = false;
  const teclas = (e) => {
    if (escolhendo) return; // a janela de escolha por cima trata as próprias teclas
    if (e.key === "Escape") { e.preventDefault(); fechar(); }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); guardar(); }
  };
  const fechar = () => { aberta = false; document.removeEventListener("keydown", teclas, true); soltarFoco(); fecharAnimado(ov); };
  const guardar = () => {
    const texto = ta.value.trim();
    if (!texto) { toast("Escreva algo na nota.", "erro"); ta.focus(); return; }
    if (leitor && destino !== st.config.notaRapidaDestinoLeitor) store.setConfig({ notaRapidaDestinoLeitor: destino });
    // A escolha do Caderno só é guardada DEPOIS da nota gravada: guardar a config redesenha a tela.
    const lembrarCad = () => { if (!leitor && rCad && destino !== store.get().config.notaRapidaDestinoCaderno) store.setConfig({ notaRapidaDestinoCaderno: destino }); };
    const paraHTML = (t) => { const escH = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); return t.split(/\n{2,}/).map((p) => `<p>${escH(p).replace(/\n/g, "<br>")}</p>`).join(""); };
    if (destino === "estapag" && rCad && edCad.isConnected) {
      edCad.insertAdjacentHTML("beforeend", paraHTML(texto));
      edCad.dispatchEvent(new Event("input", { bubbles: true })); // o editor grava pelo caminho de sempre
      edCad.dispatchEvent(new Event("cad-gravar-agora")); // e na hora, sem esperar o salvamento automático
      lembrarCad();
      fechar();
      return toast(`Nota acrescentada ao fim de “${rCad.titulo || "Sem título"}”.`, "ok");
    }
    if (destino === "material" && leitor) {
      const n = leitor.guardarNota ? leitor.guardarNota(texto) : store.addNotaMaterial({ docId: leitor.docId, pagina: leitor.pagina, texto });
      fechar();
      return toast(n ? `Nota guardada com o material, na pág. ${leitor.pagina}.` : "Não consegui guardar a nota.", n ? "ok" : "erro");
    }
    if (destino === "pagmat" && rPagMat) {
      const escH = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const html = texto.split(/\n{2,}/).map((p) => `<p>${escH(p).replace(/\n/g, "<br>")}</p>`).join("");
      const atual = (store.get().resumos.find((r) => r.id === rPagMat.id) || {}).conteudoHTML || "";
      store.editarResumo(rPagMat.id, { conteudoHTML: atual + html });
      lembrarCad();
      fechar();
      return toast(`Nota acrescentada a “${rPagMat.titulo}”.`, "ok");
    }
    lembrarCad();
    const r = store.addNotaRapida({ texto, topicoId: topId || null, cadernoId, tela: app.rotaAtual || null });
    if (cadernoId && cadernoId !== st.config.notaRapidaCaderno) store.setConfig({ notaRapidaCaderno: cadernoId });
    fechar();
    const cad = store.cadernos().find((c) => c.id === (r && r.cadernoId));
    toast(`Nota guardada${cad ? ` em “${cad.nome}”` : ""}.`, "ok");
    if (app.rotaAtual === "resumos") app.refresh();
  };
  const escolherCom = async (fn) => { escolhendo = true; try { return await fn(); } finally { escolhendo = false; } };
  document.addEventListener("keydown", teclas, true);
  ov.addEventListener("click", async (e) => {
    const dest = e.target.closest("[data-dest]");
    if (dest) { destino = dest.dataset.dest; redesenhar(); ta.focus(); return; }
    const acao = e.target.closest("[data-action]");
    if (acao && acao.dataset.action === "nota-top") {
      const v = await escolherCom(() => escolher("Tópico da nota", [{ value: "__sem", label: "Sem tópico" }, ...st.topicos.map((t) => ({ value: t.id, label: t.nome, desc: (st.disciplinas.find((x) => x.id === t.disciplinaId) || {}).nome || "" }))], { lista: true }));
      if (v) { topId = v === "__sem" ? "" : v; redesenhar(); }
      return;
    }
    if (acao && acao.dataset.action === "nota-cad") {
      const v = await escolherCom(() => escolher("Caderno da nota", store.cadernos().map((c) => ({ value: c.id, label: c.nome, cls: c.id === cadernoId ? "btn-soft" : "" })), { lista: true }));
      if (v) { cadernoId = v; redesenhar(); }
      return;
    }
    const b = e.target.closest("[data-c]");
    if (!b && e.target !== ov) return;
    if (b && b.dataset.c === "ok") guardar();
    else fechar();
  });
}

// Frente 73, E5: o ✓ da AULA. Um fluxo só, usado pelo Plano do cursinho e pelo registro de sessão.
//
// D2: aula com tópico pendente abre a janela pequena «Concluir a Aula 01», com os tópicos pendentes
//     já marcados (o ✓ comum), «também na Aula 03» em cinza, «Concluir os marcados» e «Só a aula».
//     Esc fecha sem mudar nada. Aula sem tópico, ou com todos já concluídos, conclui direto.
// D3: reabrir a aula reabre só a aula; o aviso oferece desmarcar também os tópicos.
import { abrirJanela, toast, bindActions, plural } from "../ui.js";
import { esc } from "../util.js";
import { checkConcluido } from "../componentes.js";
import { estadoAula, outrasAulasDoTopico } from "../aula-concluida.js";

// «Aula 01 - Direito Civil: contratos» → «Aula 01». Sem número, o nome inteiro.
export function rotuloAula(a) {
  const m = String(a.nome || "").match(/^\s*(aula\s*\d+[a-z]?)\b/i);
  return m ? m[1].replace(/^aula/i, "Aula").replace(/\s+/g, " ") : (a.nome || "aula");
}

// Conclui (ou reabre) a aula. `aoMudar` redesenha quem chamou.
export function alternarAula(store, aulaId, { aoMudar = () => {} } = {}) {
  const st = store.get();
  const a = (st.aulas || []).find((x) => x.id === aulaId);
  if (!a) return;
  const e = estadoAula(st, a);
  const rot = rotuloAula(a);
  if (e.concluida) {
    store.desconcluirAula(aulaId);
    aoMudar();
    const feitos = e.tops.filter((t) => t.concluido).map((t) => t.id);
    if (feitos.length) {
      toast(`${rot} reaberta. Desmarcar também ${feitos.length === 1 ? "o tópico dela" : `os ${feitos.length} tópicos dela`}?`, "ok", {
        duracao: 8000, acaoLabel: "Desmarcar", grupo: "aula-concluida",
        onAcao: () => { store.desconcluirAula(aulaId, { topicos: feitos }); aoMudar(); },
      });
    }
    return;
  }
  if (!e.pendentes.length) { store.concluirAula(aulaId); aoMudar(); return; }
  abrirJanelaConcluir(store, a, e, { aoMudar });
}

function abrirJanelaConcluir(store, a, e, { aoMudar }) {
  const st = store.get();
  const rot = rotuloAula(a);
  const jaFeitos = e.tops.length - e.pendentes.length;
  const linha = (t) => {
    const outras = outrasAulasDoTopico(st, t.id, a.id);
    const tambem = outras.length ? `<span class="ac-tambem">também na ${esc(outras.map(rotuloAula).join(", "))}</span>` : "";
    return `<div class="ac-top" data-id="${esc(t.id)}">${checkConcluido({ on: true, rotulo: t.nome, acao: "ac-tog", dados: { id: t.id } })}<span class="ac-top-txt"><span class="ac-top-nome">${esc(t.nome)}</span>${tambem}</span></div>`;
  };
  abrirJanela({
    titulo: /^Aula\s/.test(rot) ? `Concluir a ${rot}` : "Concluir a aula",
    tamanho: "sm",
    corpoHTML: `<div class="ac-janela">
      ${rot !== a.nome ? `<p class="ac-nome-aula">${esc(a.nome)}</p>` : ""}
      <p class="ac-pergunta">${e.pendentes.length === 1 ? "Concluir também o tópico dela?" : "Concluir também os tópicos dela?"}</p>
      <div class="ac-lista" role="group" aria-label="Tópicos da aula">${e.pendentes.map(linha).join("")}</div>
      ${jaFeitos ? `<p class="ac-ja">${plural(jaFeitos, "tópico já concluído", "tópicos já concluídos")}</p>` : ""}
      <div class="form-acoes">
        <button type="button" class="btn btn-ghost" data-action="ac-so-aula">Só a aula</button>
        <button type="button" class="btn btn-primary" data-action="ac-concluir">Concluir os marcados</button>
      </div>
    </div>`,
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      const marcados = () => [...corpo.querySelectorAll('.chk-concluir[data-action="ac-tog"].on')].map((b) => b.getAttribute("data-id"));
      const atualizar = () => { corpo.querySelector('[data-action="ac-concluir"]').disabled = marcados().length === 0; };
      const alternar = (b) => {
        const on = !b.classList.contains("on");
        b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
        if (on) b.setAttribute("data-on", ""); else b.removeAttribute("data-on");
        b.closest(".ac-top")?.classList.toggle("is-off", !on);
        atualizar();
      };
      // A linha inteira marca e desmarca (alvo grande no celular); o ✓ é o mesmo componente da tela.
      corpo.addEventListener("click", (ev) => {
        const linhaEl = ev.target.closest(".ac-top");
        if (!linhaEl || ev.target.closest(".chk-concluir")) return;
        alternar(linhaEl.querySelector(".chk-concluir"));
      });
      const concluir = (ids) => {
        const r = store.concluirAula(a.id, { topicos: ids });
        fechar();
        aoMudar();
        toast(r && r.topicos ? `${rot} concluída, com ${plural(r.topicos, "tópico", "tópicos")}.` : `${rot} concluída.`, "ok", { grupo: "aula-concluida" });
      };
      bindActions(corpo, {
        "ac-tog": (b) => alternar(b),
        "ac-so-aula": () => concluir([]),
        "ac-concluir": () => concluir(marcados()),
      });
      setTimeout(() => corpo.querySelector('[data-action="ac-concluir"]')?.focus(), 50);
    },
  });
}

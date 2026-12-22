// Frente 73, E9 (R2-19; decisão do usuário em 22/12/2026): o LUGAR ÚNICO para completar os dados do
// concurso depois do primeiro acesso. Abre pelo menu do concurso no topo e de qualquer ponto que precise
// deles (a janela Relevância, para a pesquisa na internet; a E11, para a retificação e a prova oral).
import { esc } from "../util.js";
import { abrirJanela, toast, dicaInfo } from "../ui.js";

// M11 (E11): o «i» do sorteio de ponto (aqui e na faixa do Edital).
export const ORAL_INFO = "Sorteia um ponto do edital, como na prova oral, e o Mentor faz a arguição no chat: uma pergunta por vez, com a avaliação da sua resposta. Fica no ··· da barra da Estrutura. Só entram os itens numerados do edital.";

const CAMPOS = [
  { k: "nome", rotulo: "Nome do concurso", ph: "Ex.: Escrevente TJSP 2026" },
  { k: "banca", rotulo: "Banca", ph: "Ex.: VUNESP" },
  { k: "cargo", rotulo: "Cargo", ph: "Ex.: Escrevente Técnico Judiciário" },
  { k: "orgao", rotulo: "Órgão", ph: "Ex.: Tribunal de Justiça de São Paulo" },
  { k: "ano", rotulo: "Ano da prova", ph: "Ex.: 2026", num: true },
];

// motivo: frase curta de por que a janela abriu (ex.: «A pesquisa na internet usa a banca e o cargo.»).
// foco: o campo que recebe o foco (o que falta). aoSalvar: chamado depois de gravar.
export function abrirDadosConcurso(app, { motivo = "", foco = "", aoSalvar } = {}) {
  const { store } = app;
  const d = store.dadosConcurso();
  const campo = (c) => `<label class="cd-campo">
      <span class="cd-rot">${esc(c.rotulo)}</span>
      <input type="text" class="cd-input" data-k="${c.k}" value="${esc(d[c.k] || "")}" placeholder="${esc(c.k === "nome" && d.rotulo ? d.rotulo : c.ph)}"${c.num ? ' inputmode="numeric" maxlength="4"' : ""} autocomplete="off" />
    </label>`;
  abrirJanela({
    titulo: "Dados do concurso",
    tamanho: "sm",
    corpoHTML: `<div class="cd-janela">
      ${motivo ? `<p class="cd-motivo">${esc(motivo)}</p>` : ""}
      <div class="cd-form">${CAMPOS.map(campo).join("")}</div>
      <div class="cd-chave-linha">
        <button type="button" class="lr-chave cd-chave" role="switch" aria-checked="${store.provaOral() === true}" data-cd-oral><span class="lr-trilho" aria-hidden="true"><i></i></span>Prova oral com sorteio de ponto</button>
        ${dicaInfo(ORAL_INFO, { assunto: "o sorteio de ponto" })}
      </div>
      <div class="form-acoes">
        <button type="button" class="btn btn-ghost" data-action="cd-cancelar">Cancelar</button>
        <button type="button" class="btn btn-primary" data-action="cd-salvar">Salvar</button>
      </div>
    </div>`,
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      const alvo = (foco && corpo.querySelector(`.cd-input[data-k="${foco}"]`)) || [...corpo.querySelectorAll(".cd-input:not([data-k=nome])")].find((i) => !i.value) || corpo.querySelector(".cd-input");
      if (alvo) alvo.setAttribute("data-autofocus", ""); // a janela põe o foco nele
      const salvar = () => {
        const v = {};
        corpo.querySelectorAll(".cd-input").forEach((i) => { v[i.dataset.k] = i.value.trim(); });
        if (v.ano && !/^\d{4}$/.test(v.ano)) {
          const i = corpo.querySelector('.cd-input[data-k="ano"]');
          i.classList.add("is-error"); i.setAttribute("aria-invalid", "true"); i.focus();
          return toast("O ano tem quatro dígitos, como 2026.", "erro");
        }
        store.atualizarConcurso(v);
        const chave = corpo.querySelector("[data-cd-oral]");
        if (chave && chave.hasAttribute("data-mexido")) store.definirProvaOral(chave.getAttribute("aria-checked") === "true");
        fechar();
        toast("Dados do concurso salvos.");
        if (aoSalvar) aoSalvar(v);
        else app.refresh();
      };
      corpo.addEventListener("click", (ev) => {
        const ch = ev.target.closest("[data-cd-oral]");
        if (ch) { ch.setAttribute("aria-checked", String(ch.getAttribute("aria-checked") !== "true")); ch.setAttribute("data-mexido", ""); return; }
        const b = ev.target.closest("[data-action]");
        if (!b) return;
        if (b.dataset.action === "cd-cancelar") fechar();
        if (b.dataset.action === "cd-salvar") salvar();
      });
      corpo.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.matches(".cd-input")) { ev.preventDefault(); salvar(); } });
      corpo.addEventListener("input", (ev) => { if (ev.target.matches(".cd-input")) { ev.target.classList.remove("is-error"); ev.target.removeAttribute("aria-invalid"); } });
    },
  });
}

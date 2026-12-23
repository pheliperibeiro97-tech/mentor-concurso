// Frente 73, E9 (R2-19; decisão do usuário em 22/12/2026): o LUGAR ÚNICO para completar os dados do
// concurso depois do primeiro acesso. Abre pelo menu do concurso no topo e de qualquer ponto que precise
// deles (a janela Relevância, para a pesquisa na internet; a E11, para a retificação e a prova oral).
// Decisão de 23/12/2026 (F74, D-74o): a data da prova, o número de questões, a duração e a regra de
// aprovação também ficam aqui, num lugar só. Configurações e as outras telas abrem esta janela.
import { esc, fmtData } from "../util.js";
import { abrirJanela, toast, dicaInfo, campoEscolhaHTML, escolherData } from "../ui.js";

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
// foco também aceita "dataProva", "numQuestoes", "duracao" e "regra" (abre a regra de aprovação).
const num = (v) => (v === null || v === undefined ? "" : String(v));
export function resumoRegra(regra) {
  const r = regra || {};
  const partes = [];
  if (r.minGeral != null) partes.push(`${r.minGeral}% de média`);
  if (r.minGrupo != null) partes.push(`${r.minGrupo}% em cada grupo`);
  const esp = Object.keys(r.minPorGrupo || {}).length;
  if (esp) partes.push(`${esp} ${esp === 1 ? "grupo com mínimo próprio" : "grupos com mínimo próprio"}`);
  return partes.join(", ");
}
// Auditoria externa (X9): a tabela por grupo é refeita enquanto o aluno digita os grupos (valores preservados).
function porGrupoHTML(grupos, regra, valores = null) {
  if (!grupos.length) return "";
  const min = (g) => (valores && valores.min[g] !== undefined ? valores.min[g] : num(regra.minPorGrupo && regra.minPorGrupo[g]));
  const peso = (g) => (valores && valores.peso[g] !== undefined ? valores.peso[g] : num(regra.pesoPorGrupo && regra.pesoPorGrupo[g]));
  return `<p class="cd-sub">Por grupo <span class="muted small">(mínimo em branco usa o padrão; peso em branco vale 1)</span></p>
    <div class="cd-grupos cd-grupos-num"><div class="cd-grupo-linha cd-grupo-cab"><span></span><b>Mínimo</b><b>Peso</b></div>
    ${grupos.map((g) => `<div class="cd-grupo-linha"><span>${esc(g)}</span><input type="text" inputmode="numeric" maxlength="3" data-min-grupo="${esc(g)}" placeholder="${num(regra.minGrupo) || "%"}" value="${esc(String(min(g) ?? ""))}" aria-label="Mínimo de ${esc(g)}" /><input type="text" inputmode="decimal" maxlength="4" data-peso-grupo="${esc(g)}" placeholder="1" value="${esc(String(peso(g) ?? ""))}" aria-label="Peso de ${esc(g)}" /></div>`).join("")}</div>
    <p class="muted small u-m-0">O mínimo do grupo elimina. Com pesos, o mínimo geral vale sobre a nota ponderada por eles; sem pesos, sobre o aproveitamento.</p>`;
}
function regraHTML(store, st, regra) {
  const grupos = store.gruposDisciplinas();
  return `<p class="muted small u-mt-0">Muitos concursos reprovam por <b>piso em um grupo</b>, não pela média. Preencha se o seu edital tiver essa regra; deixe em branco se não tiver.</p>
    <div class="cd-linha3">
      <label class="cd-campo"><span class="cd-rot">Mínimo padrão (%)</span><input type="text" inputmode="numeric" maxlength="3" class="cd-num" id="cd-min-grupo" value="${num(regra.minGrupo)}" placeholder="Ex.: 30" autocomplete="off" /></label>
      <label class="cd-campo"><span class="cd-rot">Mínimo geral (%)</span><input type="text" inputmode="numeric" maxlength="3" class="cd-num" id="cd-min-geral" value="${num(regra.minGeral)}" placeholder="Ex.: 60" autocomplete="off" /></label>
      <label class="cd-campo"><span class="cd-rot">Medir a partir de</span><input type="text" inputmode="numeric" maxlength="4" class="cd-num" id="cd-min-amostra" value="${num(regra.minAmostra)}" placeholder="30 questões" autocomplete="off" /></label>
    </div>
    ${st.disciplinas.length
      ? `<p class="cd-sub">A que grupo pertence cada disciplina</p>
         <div class="cd-grupos">${st.disciplinas.map((d) => `<label class="cd-grupo-linha"><span>${esc(d.nome)}</span><input type="text" data-grupo-disc="${d.id}" value="${esc(d.grupo || "")}" placeholder="sem grupo" autocomplete="off" /></label>`).join("")}</div>
         <p class="muted small u-m-0">O nome do grupo é livre: “Bloco I”, “Eixo 2”, o que o seu edital usar. Disciplinas sem grupo ficam de fora do cálculo.</p>
         <div class="cd-por-grupo">${porGrupoHTML(grupos, regra)}</div>`
      : `<p class="muted small u-m-0">Monte o edital primeiro para atribuir os grupos.</p>`}`;
}

// D3: o número e a duração valem para o formato escolhido; a outra aba do Simulado usa a prova importada.
const fmtAjuda = (f) => f
  ? `O “Formato da prova” do Simulado usa o número de questões e a duração em ${f === "ce" ? "Certo / errado" : "Múltipla escolha"}. Na outra aba, vale o tamanho da prova importada.`
  : "Escolha o formato para o “Formato da prova” do Simulado saber em qual aba usar o número de questões e a duração.";

export function abrirDadosConcurso(app, { motivo = "", foco = "", aoSalvar } = {}) {
  const { store } = app;
  const d = store.dadosConcurso();
  const st = store.get();
  const regra = (st.concurso && st.concurso.regra) || {};
  const dataProva = st.config.dataProva || "";
  const durH = d.duracaoMin ? Math.floor(d.duracaoMin / 60) : "", durM = d.duracaoMin ? d.duracaoMin % 60 : "";
  const campo = (c) => `<label class="cd-campo">
      <span class="cd-rot">${esc(c.rotulo)}</span>
      <input type="text" class="cd-input" data-k="${c.k}" value="${esc(d[c.k] || "")}" placeholder="${esc(c.k === "nome" && d.rotulo ? d.rotulo : c.ph)}"${c.num ? ' inputmode="numeric" maxlength="4"' : ""} autocomplete="off" />
    </label>`;
  abrirJanela({
    titulo: "Dados do concurso",
    tamanho: "md",
    corpoHTML: `<div class="cd-janela">
      ${motivo ? `<p class="cd-motivo">${esc(motivo)}</p>` : ""}
      <div class="cd-form">${CAMPOS.map(campo).join("")}</div>
      <div class="cd-chave-linha">
        <button type="button" class="lr-chave cd-chave" role="switch" aria-checked="${store.provaOral() === true}" data-cd-oral><span class="lr-trilho" aria-hidden="true"><i></i></span>Prova oral com sorteio de ponto</button>
        ${dicaInfo(ORAL_INFO, { assunto: "o sorteio de ponto" })}
      </div>
      <h3 class="cd-sec">A prova</h3>
      <div class="cd-form">
        <div class="cd-campo"><span class="cd-rot" id="cd-prova-rot">Data da prova</span>
          <span class="cd-data">${campoEscolhaHTML({ acao: "cd-data", id: "cd-prova", rotulo: "Data da prova", texto: dataProva ? fmtData(dataProva) : "", vazio: "Ainda sem data", icone: "calendar-days", dados: { valor: dataProva } })}</span>
          <span class="muted small">Define a reta final e a contagem de dias.</span></div>
        <div class="cd-campo"><span class="cd-rot" id="cd-fmt-rot">Formato da prova objetiva</span>
          <span class="seg seg-sm cd-fmt" role="group" aria-labelledby="cd-fmt-rot">
            <button type="button" data-cd-fmt="mc" class="${d.formatoProva === "mc" ? "on" : ""}" aria-pressed="${d.formatoProva === "mc"}">Múltipla escolha</button>
            <button type="button" data-cd-fmt="ce" class="${d.formatoProva === "ce" ? "on" : ""}" aria-pressed="${d.formatoProva === "ce"}">Certo / errado</button>
          </span></div>
        <div class="cd-linha2">
          <label class="cd-campo"><span class="cd-rot">Número de questões</span><input type="text" inputmode="numeric" maxlength="3" class="cd-num" id="cd-num-questoes" value="${num(d.numQuestoes)}" placeholder="Ex.: 100" autocomplete="off" /></label>
          <div class="cd-campo"><span class="cd-rot" id="cd-dur-rot">Duração</span>
            <span class="cd-dur" role="group" aria-labelledby="cd-dur-rot"><input type="text" inputmode="numeric" maxlength="2" class="cd-num" id="cd-dur-h" value="${num(durH)}" placeholder="4" aria-label="Horas" autocomplete="off" /><span>h</span><input type="text" inputmode="numeric" maxlength="2" class="cd-num" id="cd-dur-m" value="${num(durM)}" placeholder="30" aria-label="Minutos" autocomplete="off" /><span>min</span></span></div>
        </div>
        <p class="muted small u-m-0 cd-fmt-ajuda">${fmtAjuda(d.formatoProva)}</p>
      </div>
      <details class="ed-ajuda cd-regra" ${foco === "regra" ? "open" : ""}>
        <summary>Regra de aprovação${resumoRegra(regra) ? ` <span class="muted small">· ${esc(resumoRegra(regra))}</span>` : ""}</summary>
        <div class="ed-ajuda-corpo">${regraHTML(store, st, regra)}</div>
      </details>
      <div class="form-acoes">
        <button type="button" class="btn btn-ghost" data-action="cd-cancelar">Cancelar</button>
        <button type="button" class="btn btn-primary" data-action="cd-salvar">Salvar</button>
      </div>
    </div>`,
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      const FOCOS = { dataProva: "#cd-prova", numQuestoes: "#cd-num-questoes", duracao: "#cd-dur-h", regra: "#cd-min-grupo" };
      const alvo = (foco && (corpo.querySelector(FOCOS[foco] || `.cd-input[data-k="${foco}"]`))) || [...corpo.querySelectorAll(".cd-input:not([data-k=nome])")].find((i) => !i.value) || corpo.querySelector(".cd-input");
      if (foco && FOCOS[foco]) setTimeout(() => corpo.querySelector(FOCOS[foco])?.scrollIntoView({ block: "center" }), 80);
      if (alvo) alvo.setAttribute("data-autofocus", ""); // a janela põe o foco nele
      let formatoProva = d.formatoProva || null;
      corpo.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-cd-fmt]");
        if (!b) return;
        formatoProva = b.getAttribute("data-cd-fmt");
        corpo.querySelectorAll("[data-cd-fmt]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
        corpo.querySelector(".cd-fmt-ajuda").textContent = fmtAjuda(formatoProva);
      });
      const porGrupoEl = corpo.querySelector(".cd-por-grupo");
      if (porGrupoEl) corpo.addEventListener("input", (ev) => {
        if (!ev.target.matches("[data-grupo-disc]")) return;
        const valores = { min: {}, peso: {} };
        porGrupoEl.querySelectorAll("[data-min-grupo]").forEach((el) => { valores.min[el.getAttribute("data-min-grupo")] = el.value; });
        porGrupoEl.querySelectorAll("[data-peso-grupo]").forEach((el) => { valores.peso[el.getAttribute("data-peso-grupo")] = el.value; });
        const grupos = [...new Set([...corpo.querySelectorAll("[data-grupo-disc]")].map((el) => el.value.trim()).filter(Boolean))].sort();
        porGrupoEl.innerHTML = porGrupoHTML(grupos, (store.get().concurso && store.get().concurso.regra) || {}, valores);
      });
      const salvar = () => {
        const v = {};
        corpo.querySelectorAll(".cd-input").forEach((i) => { v[i.dataset.k] = i.value.trim(); });
        if (v.ano && !/^\d{4}$/.test(v.ano)) {
          const i = corpo.querySelector('.cd-input[data-k="ano"]');
          i.classList.add("is-error"); i.setAttribute("aria-invalid", "true"); i.focus();
          return toast("O ano tem quatro dígitos, como 2026.", "erro");
        }
        const nq = corpo.querySelector("#cd-num-questoes").value.trim();
        if (nq && !/^\d{1,3}$/.test(nq)) { const i = corpo.querySelector("#cd-num-questoes"); i.classList.add("is-error"); i.focus(); return toast("O número de questões é um número inteiro, como 100.", "erro"); }
        if (nq && +nq < 1) { const i = corpo.querySelector("#cd-num-questoes"); i.classList.add("is-error"); i.focus(); return toast("O número de questões começa em 1. Para tirar, deixe em branco.", "erro"); }
        const hTxt = corpo.querySelector("#cd-dur-h").value.trim(), mTxt = corpo.querySelector("#cd-dur-m").value.trim();
        if ((hTxt && !/^\d{1,2}$/.test(hTxt)) || (mTxt && (!/^\d{1,2}$/.test(mTxt) || +mTxt > 59))) { const i = corpo.querySelector(hTxt && !/^\d{1,2}$/.test(hTxt) ? "#cd-dur-h" : "#cd-dur-m"); i.classList.add("is-error"); i.focus(); return toast("A duração vai em horas e minutos, com os minutos de 0 a 59.", "erro"); }
        const h = parseInt(hTxt, 10) || 0, m = parseInt(mTxt, 10) || 0;
        v.numQuestoes = nq; v.duracaoMin = h * 60 + m || ""; v.formatoProva = formatoProva;
        store.atualizarConcurso(v);
        const dp = corpo.querySelector("#cd-prova").getAttribute("data-valor") || null;
        if (dp !== (store.get().config.dataProva || null)) store.setConfig({ dataProva: dp });
        if (corpo.querySelector("#cd-min-grupo")) {
          const porGrupo = {}, pesos = {};
          corpo.querySelectorAll("[data-min-grupo]").forEach((el) => { porGrupo[el.getAttribute("data-min-grupo")] = el.value.trim(); });
          corpo.querySelectorAll("[data-peso-grupo]").forEach((el) => { pesos[el.getAttribute("data-peso-grupo")] = el.value.trim().replace(",", "."); });
          store.setRegraAprovacao({ minGrupo: corpo.querySelector("#cd-min-grupo").value.trim(), minGeral: corpo.querySelector("#cd-min-geral").value.trim(), minAmostra: corpo.querySelector("#cd-min-amostra").value.trim(), minPorGrupo: porGrupo, pesoPorGrupo: pesos });
          corpo.querySelectorAll("[data-grupo-disc]").forEach((el) => { const id = el.getAttribute("data-grupo-disc"); const atual = (store.get().disciplinas.find((x) => x.id === id) || {}).grupo || ""; if (el.value.trim() !== atual) store.setGrupoDisciplina(id, el.value); });
        }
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
        if (b.dataset.action === "cd-data") {
          escolherData("Data da prova", { atual: b.getAttribute("data-valor") || "" }).then((v) => {
            if (v === null || v === undefined) return;
            b.setAttribute("data-valor", v);
            b.classList.toggle("is-vazio", !v);
            b.querySelector(".campo-escolha-txt").textContent = v ? fmtData(v) : "Ainda sem data";
            b.setAttribute("aria-label", `Data da prova: ${v ? fmtData(v) : "Ainda sem data"}`);
          });
          return;
        }
        if (b.dataset.action === "cd-cancelar") fechar();
        if (b.dataset.action === "cd-salvar") salvar();
      });
      corpo.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.matches(".cd-input, .cd-num")) { ev.preventDefault(); salvar(); } });
      corpo.addEventListener("input", (ev) => { if (ev.target.matches(".cd-input, .cd-num")) { ev.target.classList.remove("is-error"); ev.target.removeAttribute("aria-invalid"); } });
    },
  });
}

// Simulados — CASA ÚNICA (hub): FAZER (motor cronometrado, mc/ce) + HISTÓRICO (evolução).
// Consolida o que antes vivia espalhado como aba "Simulado" dentro de Questões e C/E.
// O motor (renderSimulado) é reaproveitado, só muda de casa; ao finalizar, o simulado
// é auto-registrado no histórico (store.registrarSimulado origem:"app"). O histórico
// também aceita simulados EXTERNOS (prova física/cursinho/outra plataforma).
import { bindActions, header, vazio, toast, abrirJanela, confirmar, plural, campoEscolhaHTML, escolherData } from "../ui.js";
import { esc, fmtData, todayISO, fmtTempoCurto } from "../util.js";
import { icone } from "../icones.js";
import { numerosCompactos } from "./pecas-comuns.js";
import renderSimulado, { correcaoSimuladoHTML, imprimirSimulado } from "./simulado.js";
import { acoesPosResposta, ligarPosResposta } from "../pos-resposta.js";

let subModo = "fazer"; // fazer | historico
let formatoAtivo = "mc"; // mc | ce

const FMT_NOME = { mc: "Múltipla escolha", ce: "Certo / errado" };
// F74 E6: cabeçalho fixo nas duas abas; «Imprimir folha» no ⋯.
const SUB_SIM = "Monte provas cronometradas com as suas questões e acompanhe a evolução.";
const menuSim = () => `<details class="doc-mais sim-mais">
    <summary class="btn btn-ghost btn-sm btn-icone" aria-label="Mais ações de Simulados">${icone("ellipsis")}</summary>
    <div class="doc-mais-pop" role="menu">
      <button class="menu-item" data-action="sim-imprimir" data-tip="Imprimir a folha do simulado (questões; com gabarito quando já corrigido)."><span class="menu-ico">${icone("printer")}</span> Imprimir folha</button>
    </div>
  </details>`;

// Mini gráfico de evolução do aproveitamento por simulado (cronológico).
function graficoSimulados(lista) {
  const serie = [...lista].reverse(); // mais antigo → mais novo
  if (serie.length < 2) return "";
  // Auditoria externa (X4): folga para «atenção» à direita e «100%» à esquerda, que cortavam no celular.
  const W = 640, H = 180, padR = 74, padTop = 14, padBottom = 24, padL = 50;
  const innerW = W - padL - padR, innerH = H - padTop - padBottom;
  const n = serie.length;
  const xAt = (i) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yAt = (p) => padTop + innerH - (p / 100) * innerH;
  const grades = [0, 50, 100]
    .map((v) => `<line x1="${padL}" y1="${yAt(v).toFixed(1)}" x2="${W - padR}" y2="${yAt(v).toFixed(1)}" class="g-grade"></line><text x="${padL - 6}" y="${(yAt(v) + 3).toFixed(1)}" class="g-eixo" text-anchor="end">${v}%</text>`)
    .join("");
  const ref = (v, cls, lbl) => `<line x1="${padL}" y1="${yAt(v).toFixed(1)}" x2="${W - padR}" y2="${yAt(v).toFixed(1)}" class="g-ref ${cls}"></line><text x="${(W - padR + 8).toFixed(1)}" y="${(yAt(v) + 3).toFixed(1)}" class="g-ref-lbl ${cls}" text-anchor="start">${lbl}</text>`;
  const linha = serie.map((s, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(s.aproveitamento).toFixed(1)}`).join(" ");
  const pontos = serie.map((s, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(s.aproveitamento).toFixed(1)}" r="3.4" class="g-ponto"><title>${esc(s.nome)}: ${s.aproveitamento}% (${s.acertos}/${s.total}) · ${fmtData(s.data)}</title></circle>`).join("");
  const passo = Math.max(1, Math.round((n - 1) / 5));
  const eixoX = serie.map((s, i) => (i % passo !== 0 && i !== n - 1 ? "" : `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" class="g-eixo" text-anchor="middle">${s.data.slice(8, 10)}/${s.data.slice(5, 7)}</text>`)).join("");
  return `<div class="grafico-svg-wrap"><svg viewBox="0 0 ${W} ${H}" class="grafico-svg" role="img" aria-label="Aproveitamento por simulado">
      ${grades}${ref(70, "g-ref-bom", "bom")}${ref(50, "g-ref-ruim", "atenção")}
      <path d="${linha}" class="g-linha"></path>${pontos}${eixoX}
    </svg></div>`;
}

// F74 E6 (D-74m): o simulado pela regra de aprovação do concurso (janela Dados do concurso;
// atalho em Configurações › Dados). Sem regra, nada. Mínimo geral sobre o aproveitamento (com pesos, sobre a nota ponderada: D1); mínimo por grupo sobre as
// disciplinas do simulado (só os feitos no app têm a divisão por disciplina).
export function vereditoRegra(store, s) {
  const st = store.get();
  const regra = (st.concurso && st.concurso.regra) || {};
  const temGrupo = regra.minGrupo != null || Object.keys(regra.minPorGrupo || {}).length > 0;
  if (regra.minGeral == null && !temGrupo) return null;
  // Auditoria externa (X3): com o desconto Cebraspe (C/E), a regra vale sobre a nota líquida, a mesma que a tela mostra.
  const ceb = s.formato === "ce" && st.config && st.config.correcaoCebraspe === true;
  const pctDe = (a, e, t) => Math.round(((ceb ? a - (e || 0) : a) / t) * 100);
  const geral = ceb && s.total > 0 ? pctDe(s.acertos || 0, s.erros || 0, s.total) : s.aproveitamento;
  const falhas = [];
  let mediuGrupo = false;
  const medidos = new Set();
  const pcts = [];
  const comPeso = store.temPesoRegra();
  if ((temGrupo || comPeso) && Array.isArray(s.porDisciplina)) {
    // Pelo id da disciplina (renomear não perde o grupo); o nome fica de reserva para os registros antigos.
    const porId = new Map(st.disciplinas.map((d) => [d.id, d.grupo || null]));
    const porNome = new Map(st.disciplinas.map((d) => [d.nome, d.grupo || null]));
    const acc = new Map();
    for (const d of s.porDisciplina) {
      const g = (d.disciplinaId && porId.get(d.disciplinaId)) || porNome.get(d.nome);
      if (!g || !(d.total > 0)) continue;
      if (!acc.has(g)) acc.set(g, { a: 0, e: 0, t: 0 });
      const x = acc.get(g); x.a += d.acertos || 0; x.e += d.erros || 0; x.t += d.total;
    }
    for (const [g, x] of acc) {
      const pct = pctDe(x.a, x.e, x.t);
      pcts.push({ grupo: g, pct });
      const min = store.minimoDoGrupo(g);
      if (min == null || !temGrupo) continue;
      mediuGrupo = true; medidos.add(g);
      if (pct < min) falhas.push(`${g} ${pct}% (mínimo ${min}%)`);
    }
  }
  // D1: com pesos, o mínimo geral é sobre a nota ponderada. Sem a nota por grupo (externo), não dá para ponderar.
  const pond = comPeso ? store.ponderarGrupos(pcts) : null;
  const semPonderar = comPeso && pond == null && regra.minGeral != null;
  const notaGeral = pond != null ? pond : geral;
  if (regra.minGeral != null && !semPonderar && notaGeral < regra.minGeral) falhas.unshift(`${pond != null ? "nota ponderada" : "geral"} ${notaGeral}% (mínimo ${regra.minGeral}%)`);
  if (regra.minGeral == null && !mediuGrupo) return null;
  if (falhas.length) return { ok: false, texto: "Reprovado na regra", det: "Abaixo do mínimo: " + falhas.join("; ") + "." };
  // Simulado parcial: grupo da regra que não caiu nele não foi medido. Não dá para dizer «aprovado na regra».
  // Rodada 4 (Antigravity): com pesos e mínimo geral, o grupo que não caiu deixa a nota ponderada incompleta.
  const presentes = new Set(pcts.map((x) => x.grupo));
  const fora = store.gruposDisciplinas().filter((g) => (temGrupo && store.minimoDoGrupo(g) != null && !medidos.has(g)) || (comPeso && regra.minGeral != null && !presentes.has(g) && !medidos.has(g)));
  if (semPonderar) return { ok: null, texto: "Regra em parte", det: `Sem a nota por grupo, não deu para ponderar pelos pesos: o mínimo geral (${regra.minGeral}%) não foi medido.${mediuGrupo ? " Os grupos medidos atingiram o mínimo." : ""}` };
  if (fora.length) return { ok: null, texto: "Regra em parte", det: `Acima do mínimo ${regra.minGeral != null ? (pond != null ? "geral (nota ponderada dos grupos que caíram) e " : "geral e ") : ""}nos grupos que caíram neste simulado. Fora dele: ${fora.join(", ")}.` };
  return { ok: true, texto: "Aprovado na regra", det: mediuGrupo ? "Acima do mínimo geral e do mínimo de cada grupo." : "Acima do mínimo geral." };
}

function cardSimulado(s, store) {
  const fmt = FMT_NOME[s.formato] || "Múltipla escolha";
  const cor = s.aproveitamento >= 70 ? "var(--success)" : s.aproveitamento < 50 ? "var(--danger)" : "var(--warn)";
  const origem = s.origem === "app" ? `<span class="sim-tag sim-tag-app">no app</span>` : `<span class="sim-tag sim-tag-ext">externo</span>`;
  const temCorrecao = s.origem === "app" && Array.isArray(s.questaoIds) && s.questaoIds.length;
  const v = vereditoRegra(store, s);
  const regraHTML = v ? `<span class="sim-regra ${v.ok ? "is-ok" : v.ok === null ? "is-parcial" : "is-reprov"}" data-tip="${esc(v.det)}">${icone(v.ok ? "circle-check" : v.ok === null ? "circle-dashed" : "triangle-alert")} ${v.texto}</span>` : "";
  return `<div class="sim-item" style="--cor:${cor}">
      <div class="sim-ring" style="background:conic-gradient(${cor} ${s.aproveitamento * 3.6}deg, var(--surface-3) 0)"><span>${s.aproveitamento}%</span></div>
      <div class="sim-corpo">
        <div class="sim-titulo">${esc(s.nome)} ${origem} ${regraHTML}</div>
        <div class="sim-meta">${fmt} · <b class="sim-ac">${s.acertos} certas</b> · <b class="sim-er">${s.erros} erradas</b>${s.brancos ? ` · ${s.brancos} em branco` : ""} · ${s.total} questões · ${fmtData(s.data)}${s.tempoSeg ? ` · ${fmtTempoCurto(s.tempoSeg)}` : ""}</div>
      </div>
      ${temCorrecao ? `<button class="btn btn-ghost btn-sm sim-corr-btn" data-action="sim-ver-correcao" data-id="${s.id}">${icone("search")} Ver correção</button>` : ""}
      <button class="sim-del" data-action="sim-remover" data-id="${s.id}" data-tip="Remover do histórico">${icone("trash-2")}</button>
    </div>`;
}

export default function renderSimulados(root, app) {
  const { store } = app;
  const st = store.get();
  // v0.30d: vindo da tarefa de simulado do plano, abre em «Novo simulado», no formato que a
  // tarefa propôs (a tarefa já disse se parte de uma prova mista fica de fora).
  if (app.params && (app.params.simProva || app.params.simN)) {
    subModo = "fazer";
    if (app.params.simFormato) formatoAtivo = app.params.simFormato === "ce" ? "ce" : "mc";
    else if (app.params.simProva) {
      const qsProva = st.questoes.filter((q) => q.provaId === app.params.simProva && !q.anulada);
      formatoAtivo = qsProva.length && qsProva.filter((q) => q.formato === "ce").length > qsProva.length / 2 ? "ce" : "mc";
    }
  }

  const subtabs = `<div class="seg u-mb-16" role="tablist">
      <button class="${subModo === "fazer" ? "on" : ""}" data-sub="fazer">${icone("clipboard-list")}<span class="seg-txt">Novo simulado</span></button>
      <button class="${subModo === "historico" ? "on" : ""}" data-sub="historico">${icone("trending-up")}<span class="seg-txt">Histórico</span></button>
    </div>`;

  if (subModo === "fazer") {
    root.innerHTML = `
      ${header("Simulados", SUB_SIM, menuSim())}
      ${subtabs}
      <div class="seg sim-fmt u-mb-16" role="group" aria-label="Formato do simulado">
        <button class="${formatoAtivo === "mc" ? "on" : ""}" data-fmt="mc">${icone("list-checks")}<span class="seg-txt">Múltipla escolha</span></button>
        <button class="${formatoAtivo === "ce" ? "on" : ""}" data-fmt="ce">${icone("check-check")}<span class="seg-txt">Certo / errado</span></button>
      </div>
      <div id="sim-body"></div>`;
    ligarSubtabs(root, app);
    root.querySelectorAll("[data-fmt]").forEach((b) => b.addEventListener("click", () => { formatoAtivo = b.getAttribute("data-fmt"); app.refresh(); }));
    root.querySelector('[data-action="sim-imprimir"]')?.addEventListener("click", () => { root.querySelector(".sim-mais")?.removeAttribute("open"); imprimirSimulado(app); });
    // Reaproveita o MOTOR existente (config → prova cronometrada → resultado).
    // IMPORTANTE: RETORNAR o cleanup do motor — no simulado em andamento ele remove o listener de
    // teclado (Esc) e para o timer. Sem o return, o cleanup se perdia: ao sair para outra tela o
    // listener do simulado VAZAVA (Esc noutra tela abria "Sair do simulado?") e o timer seguia rodando.
    return renderSimulado(root.querySelector("#sim-body"), app, formatoAtivo);
  }

  // ----- Histórico -----
  const resumo = store.simuladosResumo();
  const lista = store.simuladosLista();
  // Auditoria externa (X11): «Imprimir folha» depende das cotas do Novo simulado; no Histórico o ⋯ não aparece.
  root.innerHTML = `
    ${header("Simulados", SUB_SIM, "")}
    ${subtabs}

    ${numerosCompactos([
      { ico: "clipboard-list", num: resumo.total, rot: "Simulados" },
      { ico: "target", num: resumo.media == null ? "" : resumo.media + "%", semDado: resumo.media == null, rot: "Aproveitamento médio", tom: resumo.media == null ? "" : resumo.media >= 70 ? "ok" : resumo.media < 50 ? "baixo" : "" },
      { ico: "trending-up", num: resumo.melhor == null ? "" : resumo.melhor + "%", semDado: resumo.melhor == null, rot: "Melhor nota", tom: resumo.melhor == null ? "" : resumo.melhor >= 70 ? "ok" : resumo.melhor < 50 ? "baixo" : "" },
      { ico: "list-checks", num: resumo.questoes, rot: "Questões no total" },
    ], { rotulo: "Simulados em números", classe: "sim-nums" })}

    ${
      lista.length
        ? `${lista.length >= 2 ? `<section class="card sim-grafico"><h3 class="grafico-tit">Evolução <span class="muted small">aproveitamento por simulado</span></h3>${graficoSimulados(lista)}</section>` : ""}
           <section class="rev-secao"><div class="sim-hist-h"><h3 class="rev-secao-h">${icone("clipboard-list")} Seus simulados <span class="cnt">${lista.length}</span></h3><button class="btn btn-ghost btn-sm" data-action="sim-registrar-externo">${icone("square-pen")} Registrar simulado externo</button></div>
             <div class="sim-lista">${lista.map((s) => cardSimulado(s, store)).join("")}</div>
           </section>`
        // Empty state com AÇÃO: mandava para outra aba por escrito e não oferecia nada.
        : vazio(
            "Nenhum simulado ainda\nMonte uma prova cronometrada com as suas questões, ou registre um simulado que você fez fora do app.",
            `<button class="btn btn-add btn-sm" data-sub="fazer">${icone("clipboard-list")} Montar simulado</button>
             <button class="btn btn-ghost btn-sm" data-action="sim-registrar-externo">${icone("square-pen")} Registrar simulado externo</button>`,
            icone("clipboard-list")
          )
    }`;
  ligarSubtabs(root, app);

  root.querySelector('[data-action="sim-imprimir"]')?.addEventListener("click", () => { root.querySelector(".sim-mais")?.removeAttribute("open"); imprimirSimulado(app); });
  bindActions(root, {
    "sim-registrar-externo": () => abrirRegistrarExterno(store, app),
    "sim-ver-correcao": (el) => {
      const s = store.simuladosLista().find((x) => x.id === el.getAttribute("data-id"));
      if (!s) return;
      abrirJanela({
        titulo: `${s.nome} · ${fmtData(s.data)}`,
        corpoHTML: correcaoSimuladoHTML(app, s),
        // Onda 3a: a peça pós-resposta funciona dentro da janela (repinta só o corpo, mantendo a rolagem).
        aoMontar: (ov) => {
          const corpo = ov.querySelector(".mm-corpo") || ov;
          ligarPosResposta(corpo, store);
          bindActions(corpo, acoesPosResposta(store, app, { repintar: () => { const y = corpo.scrollTop; corpo.innerHTML = correcaoSimuladoHTML(app, s); corpo.scrollTop = y; } }));
        },
      });
    },
    "sim-remover": async (el) => {
      const s = store.simuladosLista().find((x) => x.id === el.getAttribute("data-id"));
      if (!s) return;
      if (!(await confirmar(`Remover "${esc(s.nome)}" do histórico de simulados?`))) return;
      store.removerSimulado(s.id);
      toast("Simulado removido do histórico.");
      app.refresh();
    },
  });
}

function ligarSubtabs(root, app) {
  root.querySelectorAll("[data-sub]").forEach((b) =>
    b.addEventListener("click", () => { subModo = b.getAttribute("data-sub"); app.refresh(); })
  );
}

// Modal de registro de simulado EXTERNO (prova física/cursinho/outra plataforma).
function abrirRegistrarExterno(store, app) {
  const corpoHTML = `<div class="sim-ext">
      <label class="rsx-lbl">Nome do simulado <b class="rsx-req">*</b></label>
      <input id="sim-nome" type="text" maxlength="120" placeholder="Ex.: Simulado CESPE · Direito Constitucional" />
      <div class="sim-ext-row">
        <div class="sim-ext-campo">Data ${campoEscolhaHTML({ acao: "sim-ext-data", rotulo: "Data", texto: fmtData(todayISO()), icone: "calendar-days", id: "sim-data", dados: { valor: todayISO() } })}</div>
        <div class="sim-ext-campo">Tipo <div class="seg seg-sm" role="group" aria-label="Tipo do simulado" id="sim-tipo"><button type="button" class="on" data-tipo="mc">Múltipla escolha</button><button type="button" data-tipo="ce">Certo / errado</button></div></div>
      </div>
      <label class="rsx-lbl">Resultado</label>
      <div class="sim-ext-res">
        <label class="sim-res-ac">Certas<input id="sim-ac" type="text" inputmode="numeric" maxlength="4" value="0" /></label>
        <label class="sim-res-er">Erradas<input id="sim-er" type="text" inputmode="numeric" maxlength="4" value="0" /></label>
        <label>Em branco<input id="sim-br" type="text" inputmode="numeric" maxlength="4" value="0" /></label>
      </div>
      <div class="rsx-rodape">
        <button class="btn btn-ghost" data-se-cancelar>Cancelar</button>
        <button class="btn btn-primary" data-se-ok>Salvar simulado</button>
      </div>
    </div>`;
  abrirJanela({
    titulo: "Registrar simulado externo",
    tamanho: "sm",
    corpoHTML,
    aoMontar: (overlay, fechar) => {
      const q = (s) => overlay.querySelector(s);
      // Auditoria externa (X14): data, tipo e números com os controles do app (sem os do navegador).
      let tipo = "mc";
      q("#sim-tipo").querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { tipo = b.getAttribute("data-tipo"); q("#sim-tipo").querySelectorAll("[data-tipo]").forEach((x) => x.classList.toggle("on", x === b)); }));
      const campoData = q("#sim-data");
      campoData.addEventListener("click", () => {
        escolherData("Data do simulado", { atual: campoData.getAttribute("data-valor") || todayISO(), max: todayISO(), limpar: false }).then((v) => {
          if (!v) return;
          campoData.setAttribute("data-valor", v);
          const t = campoData.querySelector(".campo-escolha-txt"); if (t) t.textContent = fmtData(v);
        });
      });
      q("[data-se-cancelar]").addEventListener("click", fechar);
      q("[data-se-ok]").addEventListener("click", () => {
        const nome = q("#sim-nome").value.trim();
        const ac = Math.max(0, parseInt(q("#sim-ac").value, 10) || 0);
        const er = Math.max(0, parseInt(q("#sim-er").value, 10) || 0);
        const br = Math.max(0, parseInt(q("#sim-br").value, 10) || 0);
        if (ac + er + br < 1) { toast("Informe o resultado (certas/erradas/branco).", "erro"); return; }
        store.registrarSimulado({ origem: "externo", nome, formato: tipo, acertos: ac, erros: er, brancos: br, data: campoData.getAttribute("data-valor") || null });
        toast("Simulado registrado no histórico.");
        fechar();
        app.refresh();
      });
    },
  });
}

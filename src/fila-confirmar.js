// FILA "A CONFIRMAR" (Onda 3, aprovada em 29/11/2026; dividida em 02/12/2026 a pedido do usuário:
// no HOJE fica só a sessão por registrar — coisa do dia; a classificação de questões e os
// vínculos de apostila vão para o EDITAL, onde mora a organização por tópicos).
//
// O que o app fez ou propôs sozinho e precisa de UM toque do usuário — no Hoje, no máximo 5
// por vez, nunca um painel à parte. Três fontes:
//   1. sessão no cronômetro que não foi registrada (parou e fechou a proposta);
//   2. questão recente sem tópico → 3 opções de um toque (src/classificador.js);
//   3. vínculo suspeito entre seção de apostila e tópico do edital: o classificador discorda
//      do vínculo que o app fez pelo título (~1/3 desses vínculos estava errado, medido).
//      Calculado em segundo plano; aparecem 2 por vez, os mais seguros primeiro.
// Nada é trocado sem o toque: "Trocar" e "Manter" ficam gravados no próprio bloco do sumário.

import { esc, fmtTempo } from "./util.js";
import { icone } from "./icones.js";
import * as crono from "./cronometro.js";
import { escolherTopico } from "./ui.js";
import { anotarClassificacao } from "./classificacao-origem.js";

// A24 (Frente 73): o nome do tópico vai INTEIRO. O corte em 70 caracteres escondia justamente a parte
// que diferencia dois itens do edital e, com o ponto final do nome, saía «dos….».
const MAX_ITENS = 5;

export function itensDaFila(store, { onde = "todos" } = {}) {
  const st = store.get();
  const itens = [];
  const nomeTop = (id) => { const t = st.topicos.find((x) => x.id === id); if (!t) return "?"; const d = st.disciplinas.find((x) => x.id === t.disciplinaId); return `${d ? d.nome + " · " : ""}${t.nome}`; };

  const sn = crono.snapshot();
  const tempo = Math.round(sn.modo === "pomodoro" ? sn.pomoEstudoSeg || 0 : sn.elapsed || 0);
  if (onde !== "edital" && !sn.running && tempo >= 60) itens.push({ tipo: "sessao", tempo });
  if (onde === "hoje") return itens;

  for (const q of store.questoesSemTopicoRecentes ? store.questoesSemTopicoRecentes(2) : []) {
    const r = store.classificarConteudo(q.enunciado || "");
    if (r && r.alternativas.length) itens.push({ tipo: "questao", q, r, nomeTop });
  }
  for (const v of store.vinculosSuspeitosProntos ? store.vinculosSuspeitosProntos(2) || [] : []) itens.push({ tipo: "vinculo", v, nomeTop });
  return itens.slice(0, onde === "edital" ? 8 : MAX_ITENS);
}

export function filaHTML(store, { onde = "hoje" } = {}) {
  const itens = itensDaFila(store, { onde });
  if (!itens.length) return "";
  const partes = itens.map((it) => {
    if (it.tipo === "sessao") {
      return `<div class="fila-item"><div class="fila-txt"><b>Sessão de ${esc(fmtTempo(it.tempo))} no cronômetro</b> <span class="muted">· ainda não registrada</span></div>
        <div class="fila-acoes"><button type="button" class="btn btn-primary btn-sm" data-fila="sessao">Registrar</button><button type="button" class="btn btn-ghost btn-sm" data-fila="descartar">Descartar</button></div></div>`;
    }
    if (it.tipo === "questao") {
      const d = it.r.disciplinaId ? (store.get().disciplinas.find((x) => x.id === it.r.disciplinaId) || {}).nome : "";
      return `<div class="fila-item"><div class="fila-txt"><b>Questão sem tópico</b>${d ? ` · ${esc(d)}` : ""} <span class="muted">“${esc(String(it.q.enunciado).slice(0, 90))}…” Em qual tópico?</span></div>
        <div class="fila-acoes classif-opcoes">${it.r.alternativas.map((a) => `<button type="button" class="classif-chip" data-fila="questao" data-q="${esc(it.q.id)}" data-top="${esc(a.topicoId)}">${esc(it.nomeTop(a.topicoId).split(" · ").slice(1).join(" · ") || it.nomeTop(a.topicoId))}</button>`).join("")}</div></div>`;
    }
    const v = it.v;
    return `<div class="fila-item"><div class="fila-txt"><b>Vínculo suspeito</b> · a seção “${esc(String(v.titulo))}” <span class="muted">(${esc(String(v.docTitulo))})</span> está em <span class="fila-atual">${esc(it.nomeTop(v.atual))}</span>; pelo conteúdo, sugiro <b>${esc(it.nomeTop(v.sugerido))}</b>.</div>
      <div class="fila-acoes"><button type="button" class="btn btn-primary btn-sm" data-fila="trocar" data-doc="${esc(v.docId)}" data-idx="${v.idx}" data-top="${esc(v.sugerido)}">Trocar</button><button type="button" class="btn btn-ghost btn-sm" data-fila="manter" data-doc="${esc(v.docId)}" data-idx="${v.idx}">Manter</button><button type="button" class="btn btn-ghost btn-sm" data-fila="outro" data-doc="${esc(v.docId)}" data-idx="${v.idx}">Outro tópico</button></div></div>`;
  });
  // Redesign C14 (PR 9): a fila não empurra mais o foco para baixo. A sessão por registrar
  // aparece inteira (é dinheiro na mesa: tempo que some se não for registrado); o resto
  // (classificação de questões, vínculos suspeitos) fica recolhido numa linha só.
  const sessao = itens[0].tipo === "sessao" ? partes[0] : "";
  const resto = (sessao ? partes.slice(1) : partes).join("");
  const nResto = itens.length - (sessao ? 1 : 0);
  const descr = [...new Set(itens.filter((i) => i.tipo !== "sessao").map((i) => (i.tipo === "questao" ? "questões sem tópico" : "vínculos de apostila")))].join(" e ");
  // v0.24 (E4): no Edital também é RECOLHÍVEL e diz «revise» (a verificação automática pode ter
  // errado). Para os vínculos há «Manter todos como estão»: dispensa a revisão de uma vez.
  if (onde === "edital") {
    const nVinc = itens.filter((i) => i.tipo === "vinculo").length;
    return `<section class="fila-confirmar fila-edital" data-fila-sec aria-label="Revisar classificações">
      <details class="fila-resto"${filaAberta ? " open" : ""}>
        <summary data-tip="${esc(`${descr.charAt(0).toUpperCase()}${descr.slice(1)}. O app classificou sozinho e pode ter se enganado.`)}">${icone("check-check")} <b>Revise ${nResto === 1 ? "1 classificação" : `${nResto} classificações`}</b> <span class="muted">· ${esc(descr)}. O app classificou sozinho e pode ter se enganado.</span><span class="fila-chev" aria-hidden="true">${icone("chevron-down")}</span></summary>
        <div class="fila-resto-corpo">${resto}
          ${nVinc > 1 ? `<div class="fila-todos"><button type="button" class="btn btn-ghost btn-sm" data-fila="manter-todos">Manter todos os vínculos como estão</button></div>` : ""}
        </div>
      </details>
    </section>`;
  }
  return `<section class="fila-confirmar" data-fila-sec aria-label="A confirmar">
    ${sessao}
    ${nResto ? `<details class="fila-resto"${filaAberta ? " open" : ""}>
      <summary data-tip="${esc(descr.charAt(0).toUpperCase() + descr.slice(1))}">${icone("check-check")} <b>${nResto} ${nResto === 1 ? "item" : "itens"} a confirmar</b> <span class="muted">· ${esc(descr)}</span><span class="fila-chev" aria-hidden="true">${icone("chevron-down")}</span></summary>
      <div class="fila-resto-corpo">${resto}</div>
    </details>` : ""}
  </section>`;
}

// Frente 73 (A24, desenho): no Edital as classificações viram UM aviso da faixa do Mentor. O vínculo
// suspeito mostra lado a lado o tópico de hoje e a sugestão (nomes inteiros), o trecho da seção sob
// pedido e as três saídas: «Usar a sugestão», «Deixar como está», «Escolher outro».
export function avisoClassificacoes(store) {
  const itens = itensDaFila(store, { onde: "edital" });
  if (!itens.length) return null;
  const st = store.get();
  const partes = itens.map((it) => {
    if (it.tipo === "questao") {
      const d = it.r.disciplinaId ? (st.disciplinas.find((x) => x.id === it.r.disciplinaId) || {}).nome : "";
      return `<div class="fila-item"><div class="fila-txt"><b>Questão sem tópico</b>${d ? ` · ${esc(d)}` : ""} <span class="muted">“${esc(String(it.q.enunciado).slice(0, 90))}…” Em qual tópico?</span></div>
        <div class="fila-acoes classif-opcoes">${it.r.alternativas.map((a) => `<button type="button" class="classif-chip" data-fila="questao" data-q="${esc(it.q.id)}" data-top="${esc(a.topicoId)}">${esc(it.nomeTop(a.topicoId).split(" · ").slice(1).join(" · ") || it.nomeTop(a.topicoId))}</button>`).join("")}</div></div>`;
    }
    const v = it.v;
    const trecho = store.trechoDoVinculo ? store.trechoDoVinculo(v.docId, v.idx) : "";
    return `<div class="fila-item fila-vinc"><div class="fila-txt"><b>Seção “${esc(String(v.titulo))}”</b> <span class="muted">· ${esc(String(v.docTitulo))}</span></div>
      <div class="fila-lado">
        <div class="fila-col"><span class="fila-rot">Hoje</span><span class="fila-atual">${esc(it.nomeTop(v.atual))}</span></div>
        <div class="fila-col"><span class="fila-rot">Sugestão</span><span class="fila-sug">${esc(it.nomeTop(v.sugerido))}</span></div>
      </div>
      ${trecho ? `<details class="fila-trecho"><summary>ver trecho</summary><p>${esc(trecho)}</p></details>` : ""}
      <div class="fila-acoes"><button type="button" class="btn btn-primary btn-sm" data-fila="trocar" data-doc="${esc(v.docId)}" data-idx="${v.idx}" data-top="${esc(v.sugerido)}">Usar a sugestão</button><button type="button" class="btn btn-ghost btn-sm" data-fila="manter" data-doc="${esc(v.docId)}" data-idx="${v.idx}">Deixar como está</button><button type="button" class="btn btn-ghost btn-sm" data-fila="outro" data-doc="${esc(v.docId)}" data-idx="${v.idx}">Escolher outro</button></div></div>`;
  });
  const n = itens.length;
  const nVinc = itens.filter((i) => i.tipo === "vinculo").length;
  const descr = [...new Set(itens.map((i) => (i.tipo === "questao" ? "questões sem tópico" : "vínculos de apostila")))].join(" e ");
  return {
    tipo: "classificacoes",
    html: `<div class="fila-edital-73" data-fila-sec><details class="fila-resto"${filaAberta ? " open" : ""}>
      <summary><b>Revise ${n === 1 ? "1 classificação" : `${n} classificações`}</b> <span class="muted">· ${esc(descr)}. O Mentor classificou sozinho e pode ter se enganado.</span><span class="fila-chev" aria-hidden="true">${icone("chevron-down")}</span></summary>
      <div class="fila-resto-corpo">${partes.join("")}
        ${nVinc > 1 ? `<div class="fila-todos"><button type="button" class="btn btn-ghost btn-sm" data-fila="manter-todos">Deixar todos os vínculos como estão</button></div>` : ""}
      </div>
    </details></div>`,
  };
}

let filaAberta = false;

export function ligarFila(raiz, app, { abrirProposta }) {
  const sec = raiz.querySelector("[data-fila-sec]");
  if (!sec) return;
  const det = sec.querySelector(".fila-resto");
  if (det) det.addEventListener("toggle", () => { filaAberta = det.open; });
  sec.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-fila]");
    if (!b) return;
    const { store } = app;
    const acao = b.dataset.fila;
    if (acao === "sessao") return abrirProposta();
    if (acao === "descartar") { crono.zerar(); return app.refresh(); }
    if (acao === "questao") { anotarClassificacao(b.dataset.top, "sugestao"); store.editarQuestao(b.dataset.q, { topicoId: b.dataset.top }); return app.refresh(); }
    // Nem o vínculo atual nem a sugestão servem: o usuário escolhe, e isso vale como "trocar".
    if (acao === "outro") {
      const escolhido = await escolherTopico(store.get(), "Vincular esta seção a qual tópico?", { semTopico: false });
      if (!escolhido) return;
      store.resolverVinculoSuspeito(b.dataset.doc, Number(b.dataset.idx), "trocar", escolhido);
      return app.refresh();
    }
    if (acao === "manter-todos") {
      for (const el of sec.querySelectorAll('[data-fila="manter"]')) store.resolverVinculoSuspeito(el.dataset.doc, Number(el.dataset.idx), "manter");
      return app.refresh();
    }
    if (acao === "trocar" || acao === "manter") {
      store.resolverVinculoSuspeito(b.dataset.doc, Number(b.dataset.idx), acao, b.dataset.top);
      return app.refresh();
    }
  });
}

// "CLASSIFIQUEI EM X · MUDAR" nos formulários (Onda 3, aprovado em 29/11/2026).
//
// Os formulários de material, resumo, erro, flashcard e questão começavam pelos seletores de
// disciplina e tópico (401 tópicos). Agora o app LÊ o que o usuário escreve e PROPÕE a
// classificação (src/classificador.js):
//   - confiança alta (texto longo, tópico isolado): já aplica — "Classifiquei em X · mudar";
//   - média/baixa ou texto curto: propõe a disciplina e PERGUNTA o tópico com 3 opções;
//   - a escolha do usuário manda: depois dela, a proposta não muda sozinha.
// Nunca vincula em silêncio a um tópico duvidoso.
//
// Como encaixa sem reescrever cada tela: os <select> de cada formulário continuam no DOM
// (escondidos) e são eles que o código de salvar de cada tela lê. Este componente só os
// PREENCHE. Um observador do documento acopla o componente a qualquer formulário conhecido
// que aparecer — tela ou janela — então as telas não precisaram mudar.

import { esc } from "./util.js";
import { icone } from "./icones.js";
import { escolherTopico } from "./ui.js";
import { anotarClassificacao } from "./classificacao-origem.js";

// Formulários conhecidos: seletor de tópico, de disciplina (se houver), campos de texto que o
// classificador lê, e o botão que mostra o tópico (questões usa botão + select escondido).
const FORMULARIOS = [
  { top: "#doc-top", fontes: ["#doc-titulo"] }, // a disciplina do material vale para a importação inteira: não mexe nela
  { top: "#res-top", disc: "#res-disc", fontes: ["#res-titulo", "#res-editor"] },
  { top: "#err-top", disc: "#err-disc", fontes: ["#err-desc", "#imp-texto"] },
  { top: "#fc-add-top", fontes: ["#fc-um-frente", "#fc-um-verso", "#fc-add-texto"], bloco: ".fc-top-linha", ancora: ".fc-top-linha" },
  { top: "#nota-top", fontes: ["#nota-texto"] }, // nota rápida (Onda 6)
  { top: "#extrair-top", fontes: ["#extrair-texto"] }, // tarefas avulsas (02/12/2026)
  { top: "#add-top", disc: "#add-disc", fontes: ["#add-texto"] }, // Lei Seca/Juris: referências
  { top: "#meta-top", disc: "#meta-disc", fontes: ["#meta-ref", "#meta-etapas", "#meta-obs"] }, // metas de leitura
  // Questões e flashcards (janelas em abas, 02/12/2026): a linha «Vincular ao tópico» some
  // inteira e a caixa do classificador entra no lugar dela.
  { top: "#q-add-top", fontes: ["#q-add-texto"], botao: "#q-add-top-btn", bloco: ".q-top-linha", ancora: ".q-top-linha" },
];
const nomeCurto = (nome) => { const n = String(nome || "").split(" · ")[0]; return n.length > 70 ? n.slice(0, 68).replace(/[\s,;:]+\S*$/, "") + "…" : n; };
const MIN_PALAVRAS = 3;

export function observarClassificacao(store) {
  const varrer = (raiz) => {
    for (const cfg of FORMULARIOS) {
      const sels = raiz.matches && raiz.matches(cfg.top) ? [raiz] : [...(raiz.querySelectorAll ? raiz.querySelectorAll(cfg.top) : [])];
      for (const sel of sels) if (!sel.dataset.classif) acoplar(store, cfg, sel);
    }
  };
  varrer(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) varrer(n);
  }).observe(document.body, { childList: true, subtree: true });
}

function acoplar(store, cfg, topSel) {
  topSel.dataset.classif = "1";
  const escopo = topSel.closest(".card, .mm-corpo, form") || topSel.parentElement;
  const discSel = cfg.disc ? escopo.querySelector(cfg.disc) : null;
  const botao = cfg.botao ? escopo.querySelector(cfg.botao) : null;
  // Esconde os controles originais (continuam no DOM: é deles que a tela lê ao salvar).
  // `style.display`, não `hidden`: um CSS de classe com `display:flex` vence o atributo.
  const sumir = (el) => { if (el) el.style.display = "none"; };
  const esconder = (el) => sumir(el && ((cfg.bloco && el.closest(cfg.bloco)) || el.closest("label") || el));
  esconder(topSel);
  if (discSel) esconder(discSel);
  sumir(botao);
  const caixa = document.createElement("div");
  caixa.className = "classif";
  const ancora = (cfg.ancora && topSel.closest(cfg.ancora)) || topSel.closest(".form-row") || topSel.closest("label") || topSel;
  ancora.parentElement.insertBefore(caixa, ancora);

  const st = () => store.get();
  const topico = (id) => st().topicos.find((t) => t.id === id);
  const nomeDisc = (id) => (st().disciplinas.find((d) => d.id === id) || {}).nome || "";
  let manual = !!topSel.value; // edição de algo já vinculado: respeita
  let ultimo = null; // última classificação
  let pedido = 0;

  const aplicar = ({ disciplinaId, topicoId }) => {
    if (discSel && disciplinaId !== undefined && discSel.value !== (disciplinaId || "")) {
      discSel.value = disciplinaId || "";
      discSel.dispatchEvent(new Event("change", { bubbles: true })); // a tela repovoa os tópicos
    }
    if (topicoId !== undefined) {
      if (topicoId && ![...topSel.options].some((o) => o.value === topicoId)) {
        const t = topico(topicoId);
        topSel.appendChild(new Option(t ? t.nome : topicoId, topicoId));
      }
      topSel.value = topicoId || "";
      topSel.dispatchEvent(new Event("change", { bubbles: true }));
      if (botao) {
        const t = topicoId && topico(topicoId);
        const txt = botao.querySelector(".rsx-topsel-txt");
        if (txt) txt.textContent = t ? `${nomeDisc(t.disciplinaId)} · ${t.nome}` : "— sem tópico —";
      }
    }
  };

  const desenhar = () => {
    const tId = topSel.value;
    const t = tId && topico(tId);
    const dId = t ? t.disciplinaId : discSel ? discSel.value : "";
    if (manual && t) {
      caixa.innerHTML = `<span class="classif-rot">${icone("tag")} Tópico:</span> <b title="${esc(t.nome)}">${esc(nomeDisc(t.disciplinaId))} · ${esc(nomeCurto(t.nome))}</b> <button type="button" class="lnk" data-c-mudar>mudar</button>`;
    } else if (ultimo && ultimo.confianca === "alta" && !ultimo.curto && t) {
      caixa.innerHTML = `<span class="classif-rot">${icone("sparkles")} Classifiquei em</span> <b title="${esc(t.nome)}">${esc(nomeDisc(t.disciplinaId))} · ${esc(nomeCurto(t.nome))}</b> <button type="button" class="lnk" data-c-mudar>mudar</button>`;
    } else if (ultimo && ultimo.alternativas.length) {
      const disc = ultimo.disciplinaId;
      caixa.innerHTML = `<span class="classif-rot">${icone("sparkles")} ${disc ? `<b>${esc(nomeDisc(disc))}</b>` : ""} · em qual tópico?</span>
        <span class="classif-opcoes">${ultimo.alternativas.map((a) => `<button type="button" class="classif-chip${a.topicoId === tId ? " on" : ""}" data-c-top="${esc(a.topicoId)}" title="${esc((topico(a.topicoId) || {}).nome || "")}">${esc(nomeCurto((topico(a.topicoId) || {}).nome))}</button>`).join("")}
        <button type="button" class="lnk" data-c-outro>outro…</button>${tId ? ` <button type="button" class="lnk" data-c-limpar>sem tópico</button>` : ""}</span>`;
    } else {
      caixa.innerHTML = `<span class="classif-rot">${icone("sparkles")} ${dId ? `${esc(nomeDisc(dId))} · ` : ""}O Mentor classifica pelo texto que você escrever.</span> <button type="button" class="lnk" data-c-outro>escolher tópico</button>`;
    }
  };

  const classificar = () => {
    if (manual) return;
    const texto = cfg.fontes.map((f) => { const el = escopo.querySelector(f); return el ? (el.value ?? el.innerText ?? "") : ""; }).join("\n").trim();
    if (texto.split(/\s+/).filter(Boolean).length < MIN_PALAVRAS) { ultimo = null; desenhar(); return; }
    const meu = ++pedido;
    Promise.resolve(store.classificarConteudo(texto)).then((r) => {
      if (meu !== pedido || manual) return;
      ultimo = r;
      if (!r) { desenhar(); return; }
      // Alta e texto longo: aplica. Senão: só a disciplina, e o tópico fica para um toque.
      if (r.confianca === "alta" && !r.curto) { anotarClassificacao(r.topicoId, "mentor"); aplicar({ disciplinaId: r.disciplinaId, topicoId: r.topicoId }); }
      else aplicar({ disciplinaId: r.disciplinaId });
      desenhar();
    }).catch(() => { ultimo = null; desenhar(); });
  };

  let espera = null;
  for (const f of cfg.fontes) {
    const el = escopo.querySelector(f);
    if (el) el.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(classificar, 500); });
  }
  caixa.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.cTop) { manual = true; anotarClassificacao(b.dataset.cTop, "sugestao"); aplicar({ disciplinaId: topico(b.dataset.cTop)?.disciplinaId, topicoId: b.dataset.cTop }); }
    else if (b.hasAttribute("data-c-limpar")) { manual = true; aplicar({ topicoId: "" }); }
    else if (b.hasAttribute("data-c-outro") || b.hasAttribute("data-c-mudar")) {
      if (b.hasAttribute("data-c-mudar") && ultimo && ultimo.alternativas.length > 1 && !manual) { manual = false; ultimo = { ...ultimo, confianca: "media" }; desenhar(); return; }
      const escolhido = await escolherTopico(st(), "Vincular a qual tópico?", { atual: topSel.value });
      if (escolhido === null || escolhido === undefined) return;
      manual = true;
      anotarClassificacao(escolhido, "usuario");
      aplicar({ disciplinaId: escolhido ? topico(escolhido)?.disciplinaId : undefined, topicoId: escolhido });
    }
    desenhar();
  });
  desenhar();
  classificar(); // texto que já veio preenchido (ex.: voltar da prévia)
}

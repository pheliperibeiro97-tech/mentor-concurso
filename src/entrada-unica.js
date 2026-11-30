// ENTRADA ÚNICA — "Mandar para o Mentor" (Onda 3, aprovada em 29/11/2026).
//
// Uma porta no Hoje no lugar de procurar a tela certa. O usuário cola ou arrasta; o app
// RECONHECE o que é e abre o formulário daquele tipo JÁ PREENCHIDO — o mesmo formulário do
// "Adicionar" de cada tela, que agora propõe disciplina e tópico sozinho (classificacao-ui.js).
// Por que abrir o formulário em vez de gravar direto: cada tipo tem um separador próprio,
// testado (questões: enunciado/alternativas/gabarito; erros: descrição | resposta), e a
// revisão dele é o "confirmar" do fluxo. A entrada única decide o TIPO; o formulário, o resto.
//
// O reconhecimento é por regras (sem IA, sem rede): é instantâneo e, quando erra, o usuário
// troca o tipo com um toque antes de mandar.

import { esc } from "./util.js";
import { icone } from "./icones.js";

export const TIPOS = {
  questao: { nome: "Questão", icone: "pencil-line" },
  "questao-ce": { nome: "Questão C/E", icone: "check-check" },
  erro: { nome: "Erro (caderno)", icone: "flag" },
  flashcard: { nome: "Flashcards", icone: "layers" },
  resumo: { nome: "Resumo / anotação", icone: "file-text" },
  tarefa: { nome: "Tarefa", icone: "calendar-days" },
  lei: { nome: "Lei seca", icone: "scroll-text" },
  material: { nome: "Material (arquivo)", icone: "library" },
};

const VERBOS_TAREFA = /^(estudar|revisar|rever|fazer|ler|reler|resolver|assistir|terminar|refazer|praticar|simular|treinar|montar|organizar)\b/i;

// Reconhece o tipo. Devolve { tipo, motivo, alternativas: [tipo, …] }.
export function detectarTipo(texto, { arquivos = 0 } = {}) {
  if (arquivos > 0) return { tipo: "material", motivo: "arquivo anexado", alternativas: [] };
  const t = String(texto || "").trim();
  if (!t) return null;
  const linhas = t.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const alternativasLetra = linhas.filter((l) => /^\(?[a-eA-E][).]\s+\S/.test(l)).length;
  const temGabarito = /\bgabarito\b|\bresposta correta\b/i.test(t);
  const ce = /\b(certo ou errado|julgue|\(\s*[CE]\s*\)|C\/E)\b/i.test(t);
  const barras = linhas.filter((l) => l.split("|").length >= 2).length;
  const pontoVirgula = linhas.filter((l) => /\s;\s/.test(l)).length;
  const asterisco = /\|\s*\*/.test(t);
  const refLei = /^(lei|lc|decreto|decreto-lei|cf|crfb|cpc|cpp|cc|cdc|cp|clt|eca|ctn)\b[\s\w.º°nº/-]*\d/i.test(t) && t.length < 140;
  const alternativas = [];
  let tipo, motivo;
  if (alternativasLetra >= 3 || (temGabarito && alternativasLetra >= 2) || asterisco) {
    tipo = "questao"; motivo = asterisco ? "formato com * na correta" : `${alternativasLetra} alternativas`;
    alternativas.push("erro", "resumo");
  } else if (ce) {
    tipo = "questao-ce"; motivo = "item de certo ou errado";
    alternativas.push("questao", "erro", "flashcard");
  } else if (barras >= 1 && barras >= linhas.length / 2) {
    tipo = "erro"; motivo = "descrição | resposta";
    alternativas.push("flashcard", "questao");
  } else if (pontoVirgula >= 1 && pontoVirgula >= linhas.length / 2) {
    tipo = "flashcard"; motivo = "frente ; verso";
    alternativas.push("erro", "resumo");
  } else if (refLei) {
    tipo = "lei"; motivo = "referência de lei";
    alternativas.push("resumo", "tarefa");
  } else if (VERBOS_TAREFA.test(t) && t.length < 200) {
    tipo = "tarefa"; motivo = "começa com uma ação";
    alternativas.push("resumo", "flashcard");
  } else {
    tipo = "resumo"; motivo = t.length > 280 ? "texto corrido" : "anotação curta";
    alternativas.push("flashcard", "erro", "tarefa");
  }
  return { tipo, motivo, alternativas };
}

// Questão parecida com uma que já existe (os primeiros 60 caracteres úteis batem).
const normal = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export function questaoParecida(texto, questoes) {
  const alvo = normal(String(texto).split(/\n/).find((l) => l.trim().length > 20) || texto).slice(0, 60);
  if (alvo.length < 30) return null;
  return (questoes || []).find((q) => normal(q.enunciado).slice(0, 60) === alvo) || null;
}

// Redesign C13 (PR 5): a captura fica RECOLHIDA numa linha no fim do Hoje e abre por escolha,
// ou sozinha quando há rascunho, conteúdo do «Compartilhar» ou um arquivo arrastado. O nome
// muda para «Adicionar conteúdo»: o reconhecimento é local, não há IA (o nome antigo prometia).
let euAberta = false;
export function entradaUnicaHTML() {
  const aberta = euAberta || !!rascunho || mostrarAoLigar;
  return `
  <section class="entrada-unica${aberta ? "" : " eu-fechada"}" data-eu>
    <button type="button" class="eu-abrir" data-eu-abrir aria-expanded="${aberta}" aria-controls="eu-corpo">${icone("plus")}<b>Adicionar conteúdo</b><span class="muted">questão, erro, trecho, tarefa, lei ou PDF</span></button>
    <div class="eu-corpo" id="eu-corpo">
    <div class="eu-cab">${icone("plus")} <b>Adicionar conteúdo</b>
      <span class="muted small">Cole uma questão, um erro, um trecho, uma tarefa ou uma lei, ou arraste um PDF. O app reconhece o tipo e abre o lugar certo, já preenchido.</span>
      <button type="button" class="btn-fechar eu-fechar" data-eu-fechar aria-label="Recolher">${icone("chevron-up")}</button></div>
    <label class="sr-only" for="eu-texto">O que você quer guardar</label>
    <textarea id="eu-texto" class="eu-texto" rows="2" placeholder="Ex.: (TJSP 2023) Concedida a tutela antecipada… a) … b) … Gabarito: B"></textarea>
    <div class="eu-detectado" data-eu-det hidden></div>
    <div class="eu-acoes">
      <button type="button" class="btn btn-primary btn-sm" data-eu-mandar disabled>Adicionar</button>
      <label class="btn btn-ghost btn-sm btn-file">${icone("paperclip")} PDF ou imagem
        <input id="eu-arquivo" type="file" accept=".pdf,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,image/jpeg,image/png,image/webp" multiple hidden />
      </label>
    </div>
    </div>
  </section>`;
}

// RASCUNHO (Onda 9): o texto sobrevive a um redesenho da tela Hoje. Antes, qualquer redesenho
// em segundo plano (sincronização, fim do carregamento) trocava o campo por um vazio e levava o
// que a pessoa estava digitando; o conteúdo vindo do "Compartilhar" do celular sumia assim.
let rascunho = "";
let mostrarAoLigar = false;
// Põe um texto no campo (vindo de fora: o "Compartilhar" do celular). Vale mesmo que a tela
// ainda não esteja montada: entra quando ela for desenhada. Sem dar foco: no celular o foco abre
// o teclado por cima justamente do que chegou; a tela só rola até o cartão, com "Mandar" pronto.
export function preencherEntradaUnica(texto) {
  rascunho = String(texto || "");
  mostrarAoLigar = true;
  euAberta = true; // chegou conteúdo: a captura abre (redesign C13 — ela fica recolhida por padrão)
  const card = typeof document !== "undefined" && document.querySelector("[data-eu]");
  if (card) {
    card.classList.remove("eu-fechada");
    card.querySelector("[data-eu-abrir]")?.setAttribute("aria-expanded", "true");
  }
  const ta = typeof document !== "undefined" && document.querySelector("#eu-texto");
  if (ta) {
    ta.value = rascunho;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

// Abre o formulário do tipo, preenchido. `abridores` vem do chamador (as telas), para este
// módulo não importar todas elas.
export function ligarEntradaUnica(raiz, app, abridores) {
  const card = raiz.querySelector("[data-eu]");
  if (!card) return;
  const ta = card.querySelector("#eu-texto");
  const det = card.querySelector("[data-eu-det]");
  const btn = card.querySelector("[data-eu-mandar]");
  const abrirCaptura = (focar) => {
    euAberta = true;
    card.classList.remove("eu-fechada");
    card.querySelector("[data-eu-abrir]").setAttribute("aria-expanded", "true");
    if (focar) setTimeout(() => ta.focus(), 0);
  };
  card.querySelector("[data-eu-abrir]").addEventListener("click", () => abrirCaptura(true));
  card.querySelector("[data-eu-fechar]").addEventListener("click", () => {
    euAberta = false;
    card.classList.add("eu-fechada");
    const ab = card.querySelector("[data-eu-abrir]");
    ab.setAttribute("aria-expanded", "false");
    ab.focus();
  });
  let escolhido = null;
  let deteccao = null;
  const desenhar = () => {
    deteccao = detectarTipo(ta.value);
    btn.disabled = !deteccao;
    if (!deteccao) { det.hidden = true; return; }
    const tipo = escolhido || deteccao.tipo;
    const parecida = (tipo === "questao" || tipo === "questao-ce") ? questaoParecida(ta.value, app.store.get().questoes) : null;
    const opcoes = [deteccao.tipo, ...deteccao.alternativas].filter((v, i, a) => a.indexOf(v) === i);
    det.hidden = false;
    det.innerHTML = `<span class="muted small">Entendi como${escolhido ? "" : ` (${esc(deteccao.motivo)})`}:</span>
      ${opcoes.map((o) => `<button type="button" class="classif-chip${o === tipo ? " on" : ""}" data-eu-tipo="${o}">${icone(TIPOS[o].icone)} ${esc(TIPOS[o].nome)}</button>`).join("")}
      ${parecida ? `<span class="eu-aviso small">${icone("triangle-alert")} Parecida com uma questão que você já tem: «${esc(String(parecida.enunciado).slice(0, 70))}…»</span>` : ""}`;
  };
  let espera = null;
  ta.addEventListener("input", () => { rascunho = ta.value; escolhido = null; clearTimeout(espera); espera = setTimeout(desenhar, 250); });
  if (rascunho && !ta.value) {
    ta.value = rascunho;
    desenhar();
    if (mostrarAoLigar) { mostrarAoLigar = false; setTimeout(() => card.scrollIntoView({ block: "center" }), 0); }
  }
  det.addEventListener("click", (e) => { const b = e.target.closest("[data-eu-tipo]"); if (b) { escolhido = b.dataset.euTipo; desenhar(); } });
  const mandar = (arquivos) => {
    const texto = ta.value.trim();
    const tipo = arquivos && arquivos.length ? "material" : escolhido || (deteccao && deteccao.tipo);
    if (!tipo) return;
    const abrir = abridores[tipo];
    if (!abrir) return;
    abrir(texto, arquivos);
    ta.value = ""; rascunho = ""; escolhido = null; desenhar();
  };
  btn.addEventListener("click", () => mandar(null));
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); mandar(null); } });
  card.querySelector("#eu-arquivo").addEventListener("change", (e) => { const f = [...(e.target.files || [])]; if (f.length) mandar(f); e.target.value = ""; });
  card.addEventListener("dragover", (e) => { e.preventDefault(); card.classList.add("eu-sobre"); if (card.classList.contains("eu-fechada")) abrirCaptura(false); });
  card.addEventListener("dragleave", () => card.classList.remove("eu-sobre"));
  card.addEventListener("drop", (e) => {
    e.preventDefault();
    card.classList.remove("eu-sobre");
    const f = [...((e.dataTransfer && e.dataTransfer.files) || [])];
    if (f.length) mandar(f);
    else if (e.dataTransfer) { ta.value = e.dataTransfer.getData("text") || ""; desenhar(); }
  });
}

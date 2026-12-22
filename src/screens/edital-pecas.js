// Frente 73: PEÇAS COMUNS da tela Edital (Estrutura, Dossiê, Plano do cursinho, painel).
//
// Regra da tela: mesma função = mesmo componente = mesmo tamanho, peso, cor e alinhamento.
// Toda vista monta as suas listas com estas peças; o CSS delas é o bloco «Frente 73: peças do
// Edital» no fim do styles.css, com a régua (--ed-ctl-h, --ed-linha-min, colunas fixas).
//
//   cabecalhoDisciplina  cabeçalho de grupo (disciplina): bolinha, nome, x/y + barra fina, meta, ···, seta
//   grupo                cabeçalho + corpo montado sob demanda (adiar), aberto/fechado sem refazer a tela
//   linhaTopico          linha comum: ✓ · nome (+ detalhe) · dados · sinal · ···   (tipo "aula" também)
//   barraControles       a barra única da vista: controles à esquerda e à direita, todos da mesma altura
//   menuMais             o «···» (só o ícone, 28×28, com aria-label)
//   faixaMentor          uma voz do Mentor por vez, com «+N avisos»
//   indiceTopicos        um índice por render: aproveitamento, estudo e acervo de cada tópico
//   ligarGrupos          abre e fecha os grupos (e a aula) sem re-render, e lembra o estado
import { esc, fmtData } from "../util.js";
import { icone } from "../icones.js";
import { adiar, abrirAdiado } from "../adiado.js";

// ---------------------------------------------------------------- «···»
export function menuMais({ rotulo = "Mais ações", itens = "", adiado = false, classe = "" } = {}) {
  const pop = `<div class="doc-mais-pop" role="menu">${typeof itens === "function" ? itens() : itens}</div>`;
  return `<details class="doc-mais ed-mais ${classe}"${adiado ? ` data-adiado="${adiar(() => pop)}"` : ""}>
    <summary class="ed-mais-sum" aria-label="${esc(rotulo)}">${icone("ellipsis")}</summary>${adiado ? "" : pop}
  </details>`;
}
// Item de menu marcado (escolha entre opções, ex.: «Ordem do estudo»).
export function itemMarcado({ rotulo, on, acao, dados = {} }) {
  const d = Object.entries(dados).map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join("");
  return `<button type="button" class="menu-item ed-menu-marcado${on ? " on" : ""}" role="menuitemradio" aria-checked="${on}" data-action="${esc(acao)}"${d}><span class="menu-ico">${on ? icone("check") : ""}</span> ${esc(rotulo)}</button>`;
}

// ---------------------------------------------------------------- cabeçalho e grupo
// `feitos`/`total`: a contagem «x/y» e a barra fina 56×4 (o % vai no tooltip). `meta`: HTML da vista
// (Dossiê: «Painel»). `acoes`: HTML do menu (vira o ··· logo depois do nome, na ordem do Tab).
// `contaAttrs`: `atributosConta(...)`, para o ✓ trocar a contagem sem refazer a tela (N14).
// `foraNaoCai`: quantos «Não cai» ficaram fora da conta (R2-16), dito no tooltip.
export function cabecalhoDisciplina({ chave, nome, cor, feitos = null, total = null, unidade = "", meta = "", acoes = "", rotuloAcoes = "", aberta = false, tipContagem = "", contaAttrs = "", foraNaoCai = 0 }) {
  const temConta = total !== null && total !== undefined;
  const pct = temConta && total ? Math.round((feitos / total) * 100) : 0;
  const fora = foraNaoCai ? ` · ${foraNaoCai} ${foraNaoCai === 1 ? "tópico marcado como Não cai fica fora" : "tópicos marcados como Não cai ficam fora"}` : "";
  const tip = tipContagem || (temConta ? `${feitos} de ${total}${unidade ? " " + unidade : ""} concluídos (${pct}%)${fora}` : "");
  return `<div class="ed-cab" style="--acc:${cor}">
    <button type="button" class="ed-cab-tog" data-ed-tog aria-expanded="${aberta}">
      <span class="ed-cab-dot" aria-hidden="true"></span>
      <span class="ed-cab-nome">${esc(nome)}</span>
      ${temConta ? `<span class="ed-cab-conta" data-tip="${esc(tip)}"${tipContagem ? ' data-conta-tip="fixo"' : ""}${contaAttrs}><span class="ed-num">${feitos}/${total}</span><span class="ed-cab-barra" aria-hidden="true"><i style="width:${pct}%"></i></span></span>` : ""}
    </button>
    ${meta ? `<span class="ed-cab-meta">${meta}</span>` : ""}
    <span class="ed-col-acao">${acoes ? menuMais({ rotulo: rotuloAcoes || `Ações da disciplina ${nome}`, itens: acoes, adiado: true }) : ""}</span>
    <button type="button" class="ed-cab-seta" data-ed-tog tabindex="-1" aria-hidden="true">${icone("chevron-down")}</button>
  </div>`;
}
// Grupo = cabeçalho + corpo. Fechado, o corpo não entra no DOM (adiar): edital de 400 tópicos.
export function grupo({ chave, aberta, cabecalho, corpo, classe = "" }) {
  const conteudo = () => (typeof corpo === "function" ? corpo() : corpo);
  return `<section class="ed-grupo ${classe}" data-ed-grupo="${esc(chave)}"${aberta ? " data-aberta" : ""}>
    ${cabecalho}
    <div class="ed-grupo-corpo"${aberta ? "" : ` hidden data-adiado="${adiar(conteudo)}"`}>${aberta ? conteudo() : ""}</div>
  </section>`;
}

// ---------------------------------------------------------------- linha
// `check`: HTML do ✓ (checkConcluido) ou vazio (a coluna fica reservada). `nome`: texto; `acaoNome`
// e `dadosNome` fazem do nome um botão (abre o dossiê, por ex.). `detalhe`: HTML cinza de uma linha.
// `dados`: colunas fixas à direita. `sinal`: o espaço de 12 px (revisão vencida, prioridade).
// `acoes`: HTML do menu ··· (ou vazio). `tipo: "aula"` muda só o peso visual do nome.
export function linhaTopico({ id = "", nome, tipNome = "", acaoNome = "", dadosNome = {}, abreDossie = false, detalhe = "", dados = "", sinal = "", acoes = "", rotuloAcoes = "", check = "", concluido = false, selecionado = false, tipo = "topico", classe = "", attrs = "" }) {
  const dn = Object.entries(dadosNome).map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join("");
  const nomeHTML = acaoNome
    ? `<button type="button" class="ed-l-nome" data-action="${esc(acaoNome)}"${dn}${tipNome ? ` data-tip="${esc(tipNome)}"` : ""}><span class="ed-l-nome-txt">${esc(nome)}</span>${abreDossie ? `<span class="ed-l-abrir" aria-hidden="true">${icone("external-link")}</span>` : ""}</button>`
    : `<span class="ed-l-nome"${tipNome ? ` data-tip="${esc(tipNome)}"` : ""}><span class="ed-l-nome-txt">${esc(nome)}</span></span>`;
  return `<div class="ed-linha ed-linha-${tipo}${concluido ? " is-done" : ""}${selecionado ? " is-sel" : ""} ${classe}"${id ? ` data-id="${esc(id)}"` : ""} ${attrs}>
    <span class="ed-l-chk">${check}</span>
    <span class="ed-l-txt">${nomeHTML}${detalhe ? `<span class="ed-l-det">${detalhe}</span>` : ""}</span>
    <span class="ed-l-dados">${dados}</span>
    <span class="ed-l-sinal">${sinal}</span>
    <span class="ed-col-acao">${acoes ? menuMais({ rotulo: rotuloAcoes || `Ações de ${nome}`, itens: acoes, adiado: true }) : ""}</span>
  </div>`;
}

// ---------------------------------------------------------------- barra
export function barraControles({ esquerda = "", direita = "", classe = "" }) {
  return `<div class="ed-barra-73 ${classe}" role="toolbar" aria-label="Controles da vista">
    <div class="ed-barra-esq">${esquerda}</div><div class="ed-barra-dir">${direita}</div>
  </div>`;
}

// ---------------------------------------------------------------- faixa do Mentor
// Prioridade (PLANO §3): classificações a revisar > proposta de relevância > repetidos > retificação >
// progresso do trabalho de fundo. Mostra UM aviso; os demais ficam em «+N avisos», que abre a lista.
const PRIORIDADE = { classificacoes: 1, relevancia: 2, repetidos: 3, retificacao: 4, progresso: 5 };
export function faixaMentor(avisos = []) {
  const lista = avisos.filter(Boolean).sort((a, b) => (PRIORIDADE[a.tipo] || 9) - (PRIORIDADE[b.tipo] || 9));
  if (!lista.length) return "";
  const item = (a) => `<div class="ed-faixa-item"><span class="ed-faixa-txt">${a.html}</span>${a.acoes ? `<span class="ed-faixa-acoes">${a.acoes}</span>` : ""}</div>`;
  const [primeiro, ...resto] = lista;
  return `<div class="ed-faixa" role="status">
    <span class="orb orb-sm" aria-hidden="true"></span>
    <div class="ed-faixa-corpo">${item(primeiro)}${resto.length ? `<details class="ed-faixa-mais"><summary>+${resto.length} ${resto.length === 1 ? "aviso" : "avisos"}</summary>${resto.map(item).join("")}</details>` : ""}</div>
  </div>`;
}

// ---------------------------------------------------------------- índice
// Uma passada só por coleção: aproveitamento (índice único do store, N1), estudo (vezes e último dia),
// acervo (materiais, questões, flashcards) e revisão vencida. Acaba com os laços repetidos por linha.
export function indiceTopicos(store) {
  const st = store.get();
  const aprov = store.aproveitamentoTopicos();
  const estudo = new Map();
  for (const s of st.sessoes) {
    if (!s.topicoId) continue;
    const o = estudo.get(s.topicoId) || { vezes: 0, ultima: "", tempoSeg: 0 };
    o.vezes++; o.tempoSeg += s.tempoSeg || 0; if (s.data > o.ultima) o.ultima = s.data;
    estudo.set(s.topicoId, o);
  }
  const conta = (arr, chave) => { const m = new Map(); for (const it of arr || []) for (const k of [].concat(chave(it) || [])) if (k) m.set(k, (m.get(k) || 0) + 1); return m; };
  const mat = conta(st.documentos, (d) => (Array.isArray(d.topicoIds) && d.topicoIds.length ? d.topicoIds : d.topicoId));
  const qs = conta(st.questoes, (q) => q.topicoId);
  const fcs = conta(st.flashcards, (f) => f.topicoId);
  // Erros do caderno por tópico (a mesma regra de `cadernoErros()`: tentativa errada que não saiu
  // do caderno, mais os erros anotados à mão).
  const topDaQuestao = new Map(st.questoes.map((q) => [q.id, q.topicoId]));
  const erros = conta((st.tentativas || []).filter((t) => !t.acertou && !t.foraDoCaderno), (t) => topDaQuestao.get(t.questaoId));
  for (const e of st.errosManuais || []) if (e.topicoId) erros.set(e.topicoId, (erros.get(e.topicoId) || 0) + 1);
  return {
    aprov: (id) => store.aproveitamentoTopico(id, aprov),
    estudo: (id) => estudo.get(id) || { vezes: 0, ultima: "", tempoSeg: 0 },
    acervo: (id) => ({ materiais: mat.get(id) || 0, questoes: qs.get(id) || 0, flashcards: fcs.get(id) || 0, erros: erros.get(id) || 0 }),
  };
}

// ---------------------------------------------------------------- abrir e fechar
// Clique num `[data-ed-tog]`: alterna o grupo mais próximo, monta o corpo adiado e avisa
// `aoAlternar(chave, aberta)` para a tela lembrar. Sem refazer a tela inteira.
export function alternarGrupo(g, abrir = null) {
  if (!g) return;
  const aberta = abrir === null ? !g.hasAttribute("data-aberta") : abrir;
  const corpo = g.querySelector(":scope > .ed-grupo-corpo");
  g.toggleAttribute("data-aberta", aberta);
  if (corpo) { if (aberta) abrirAdiado(corpo); corpo.hidden = !aberta; }
  g.querySelectorAll(":scope > .ed-cab [data-ed-tog], :scope > .ed-linha [data-ed-tog]").forEach((b) => { if (b.hasAttribute("aria-expanded")) b.setAttribute("aria-expanded", String(aberta)); });
  return aberta;
}
export function ligarGrupos(raiz, aoAlternar) {
  if (!raiz) return;
  raiz.__edAoAlternar = aoAlternar || null;
  if (raiz.__edGruposLigado) return;
  raiz.__edGruposLigado = true;
  raiz.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-ed-tog]");
    if (!b || !raiz.contains(b)) return;
    const g = b.closest("[data-ed-grupo]");
    if (!g) return;
    e.preventDefault();
    const aberta = alternarGrupo(g);
    if (raiz.__edAoAlternar) raiz.__edAoAlternar(g.getAttribute("data-ed-grupo"), aberta);
  });
}

// Texto curto de «há quanto tempo» (o mesmo da Estrutura).
export function haQuanto(iso, hojeISO) {
  if (!iso) return "";
  const d = (s) => { const [y, m, dd] = String(s).slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, dd); };
  const n = Math.round((d(hojeISO) - d(iso)) / 86400000);
  if (n <= 0) return "hoje";
  if (n === 1) return "ontem";
  return n < 30 ? `há ${n} dias` : fmtData(iso);
}

// Tooltip do anel de cobertura, montado por função (espaço reservado da E1): hoje só «N de M tópicos
// concluídos»; F1 («Estudados»), M10 (projeção até a prova) e R2-15 (checklist da banca) somam linhas.
export function tipCobertura({ cobertos = 0, total = 0, linhas = [] } = {}) {
  const base = `${cobertos} de ${total} ${total === 1 ? "tópico concluído" : "tópicos concluídos"}`;
  return [base, ...linhas.filter(Boolean)].join("\n");
}

// ---------------------------------------------------------------- seleção (modo Selecionar)
// Caixa quadrada VAZADA (A16: sempre na 1ª coluna, no lugar do ✓). Marcada = quadradinho primário
// dentro, como as caixas de vincular do editor (A17): nunca se confunde com o ✓ de concluir.
export function checkSelecao({ on = false, rotulo = "", id = "" } = {}) {
  return `<button type="button" class="chk-sel${on ? " on" : ""}" data-action="sel-top" data-id="${esc(id)}" role="checkbox" aria-checked="${on}" aria-label="${esc(`Selecionar: ${rotulo}`)}"></button>`;
}

// ---------------------------------------------------------------- anel pequeno (D10)
// O anel de 28 px do cabeçalho da página, sem número dentro: o «12% concluído» vem ao lado.
export function anelMini(pct, { tamanho = 28, traco = 3 } = {}) {
  const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const r = (tamanho - traco) / 2, c = 2 * Math.PI * r, cx = tamanho / 2;
  return `<svg class="ed-anel" viewBox="0 0 ${tamanho} ${tamanho}" width="${tamanho}" height="${tamanho}" aria-hidden="true">
    <circle class="ed-anel-bg" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke-width="${traco}"></circle>
    <circle class="ed-anel-val" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke-width="${traco}" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - p / 100)).toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"></circle>
  </svg>`;
}

// ---------------------------------------------------------------- N14: contagens sem refazer a tela
// Toda contagem «x/y» que depende de tópicos marca os ids em `data-conta-tops` (e a regra em
// `data-conta-regra`: «cob» = a cobertura, sem os «Não cai»; «bruta» = todos). Depois do ✓, só
// essas contagens e a linha do tópico são trocadas.
export function atributosConta(topicos, regra = "cob") {
  return ` data-conta-tops="${esc(topicos.map((t) => t.id).join(","))}" data-conta-regra="${regra}"`;
}
export function atualizarAposConcluir(raiz, store, id) {
  const st = store.get();
  const t = st.topicos.find((x) => x.id === id);
  if (!t) return;
  const on = !!t.concluido;
  raiz.querySelectorAll(`.chk-concluir[data-action="done-top"][data-id="${CSS.escape(id)}"]`).forEach((b) => {
    b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
    b.setAttribute("aria-label", `${on ? "Reabrir" : "Concluir"}: ${t.nome}`);
    if (on) b.setAttribute("data-on", ""); else b.removeAttribute("data-on");
  });
  raiz.querySelectorAll(`.ed-linha[data-id="${CSS.escape(id)}"], .ddx-card[data-id="${CSS.escape(id)}"]`).forEach((l) => l.classList.toggle("is-done", on));
  const porId = new Map(st.topicos.map((x) => [x.id, x]));
  raiz.querySelectorAll("[data-conta-tops]").forEach((el) => {
    const ids = el.getAttribute("data-conta-tops").split(",");
    if (!ids.includes(id)) return;
    const tops = ids.map((x) => porId.get(x)).filter(Boolean);
    const c = el.getAttribute("data-conta-regra") === "bruta"
      ? { concluidos: tops.filter((x) => x.concluido).length, total: tops.length }
      : store.coberturaDeTopicos(tops);
    const pct = c.total ? Math.round((c.concluidos / c.total) * 100) : 0;
    const num = el.querySelector(".ed-num") || el;
    num.textContent = `${c.concluidos}/${c.total}`;
    const barra = el.querySelector(".ed-cab-barra > i");
    if (barra) barra.style.width = pct + "%";
    if (el.hasAttribute("data-tip") && el.getAttribute("data-conta-tip") !== "fixo") el.setAttribute("data-tip", el.getAttribute("data-tip").replace(/^\d+ de \d+/, `${c.concluidos} de ${c.total}`).replace(/\(\d+%\)/, `(${pct}%)`));
  });
}

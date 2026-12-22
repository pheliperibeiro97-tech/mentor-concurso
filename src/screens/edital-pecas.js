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
import { APROV_MIN_COR, pesoEfetivo } from "../store.js";
import { checkConcluido } from "../componentes.js";
import { subitensDe, progressoSubitens, nomeNaLinha } from "../subitens.js";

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
// `unidadeVisivel`: a unidade aparece ao lado do número («3/12 aulas»). Só onde a lista mistura unidades
// (o Plano do cursinho «Ver por aula» conta aulas nas disciplinas e tópicos em «Fora de qualquer aula»).
export function cabecalhoDisciplina({ chave, nome, cor, feitos = null, total = null, unidade = "", unidadeVisivel = false, meta = "", acoes = "", rotuloAcoes = "", aberta = false, tipContagem = "", tipDisc = false, contaAttrs = "", foraNaoCai = 0 }) {
  const temConta = total !== null && total !== undefined;
  const pct = temConta && total ? Math.round((feitos / total) * 100) : 0;
  const fora = foraNaoCai ? ` · ${foraNaoCai} ${foraNaoCai === 1 ? "tópico marcado como Não cai fica fora" : "tópicos marcados como Não cai ficam fora"}` : "";
  const tip = tipContagem || (temConta ? `${feitos} de ${total}${unidade ? " " + unidade : ""} concluídos (${pct}%)${fora}` : "");
  return `<div class="ed-cab" style="--acc:${cor}">
    <button type="button" class="ed-cab-tog" data-ed-tog aria-expanded="${aberta}">
      <span class="ed-cab-dot" aria-hidden="true"></span>
      <span class="ed-cab-nome">${esc(nome)}</span>
      ${temConta ? `<span class="ed-cab-conta" data-tip="${esc(tip)}"${tipDisc ? ' data-conta-tip="disc"' : tipContagem ? ' data-conta-tip="fixo"' : ""}${contaAttrs}><span class="ed-num">${feitos}/${total}</span>${unidadeVisivel && unidade ? `<span class="ed-cab-un">${esc(unidade)}</span>` : ""}<span class="ed-cab-barra" aria-hidden="true"><i style="width:${pct}%"></i></span></span>` : ""}
    </button>
    ${meta ? `<span class="ed-cab-meta">${meta}</span>` : ""}
    <span class="ed-col-acao">${acoes ? menuMais({ rotulo: rotuloAcoes || `Ações da disciplina ${nome}`, itens: acoes, adiado: true }) : ""}</span>
    <button type="button" class="ed-cab-seta" data-ed-tog tabindex="-1" aria-hidden="true">${icone("chevron-down")}</button>
  </div>`;
}
// M6 (E11): o balão do cabeçalho da disciplina, só com números, montado aqui (sem IA). A 1ª linha é a de
// sempre («N de M tópicos concluídos (x%)»); as outras dizem onde a disciplina está. `ix`: o índice da
// render (indiceTopicos). Remontado inteiro depois do ✓ (atualizarAposConcluir).
export function tipDisciplina(store, tops, ix) {
  const c = store.coberturaDeTopicos(tops);
  const pct = c.total ? Math.round((c.concluidos / c.total) * 100) : 0;
  const linhas = [`${c.concluidos} de ${c.total} ${c.total === 1 ? "tópico concluído" : "tópicos concluídos"} (${pct}%)`];
  const e = store.estudadosDeTopicos(tops);
  let acertos = 0, feitas = 0, rev = 0;
  for (const t of tops) { const a = ix.aprov(t.id); acertos += a.acertos || 0; feitas += a.feitas || 0; const r = ix.revisao(t.id); if (r) rev += r.n; }
  linhas.push(`${e.estudados} ${e.estudados === 1 ? "estudado" : "estudados"} · ${feitas ? `aproveitamento ${Math.round((acertos / feitas) * 100)}% em ${feitas} ${feitas === 1 ? "questão" : "questões"}` : "nenhuma questão respondida"}`);
  const altos = tops.filter((t) => !t.naoCai && !t.concluido && pesoEfetivo(t) >= 50).length;
  if (altos) linhas.push(`${altos} de relevância Alta ou Altíssima por concluir`);
  if (rev) linhas.push(`${rev} ${rev === 1 ? "revisão vencida" : "revisões vencidas"}`);
  if (c.foraNaoCai) linhas.push(`${c.foraNaoCai} ${c.foraNaoCai === 1 ? "tópico marcado como Não cai fica fora" : "tópicos marcados como Não cai ficam fora"}`);
  return linhas.join("\n");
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
const PRIORIDADE = { classificacoes: 1, proposta: 2, relevancia: 2, repetidos: 3, retificacao: 4, lacunas: 5, progresso: 6 };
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
  // F4 (E11): revisões vencidas por tópico, com `revisoesConsolidadas()` uma vez por render (não por linha).
  const revVenc = new Map();
  for (const r of store.revisoesConsolidadas()) {
    if (r.status !== "atrasada" || !r.topicoId) continue;
    const o = revVenc.get(r.topicoId) || { n: 0, dias: 0 };
    o.n++; o.dias = Math.max(o.dias, r.diasAtraso || 0);
    revVenc.set(r.topicoId, o);
  }
  return {
    revisao: (id) => revVenc.get(id) || null,
    aprov: (id) => store.aproveitamentoTopico(id, aprov),
    estudo: (id) => estudo.get(id) || { vezes: 0, ultima: "", tempoSeg: 0 },
    acervo: (id) => ({ materiais: mat.get(id) || 0, questoes: qs.get(id) || 0, flashcards: fcs.get(id) || 0, erros: erros.get(id) || 0 }),
  };
}

// F4 (E11): revisão vencida à vista. Um ponto de 6 px no espaço de sinal da linha (12 px), com o tooltip;
// a área de passar o mouse é o espaço inteiro. Sem revisão vencida, o espaço fica vazio.
export function sinalRevisao(rv) {
  if (!rv || !rv.n) return "";
  const quando = rv.dias <= 1 ? "desde ontem" : `há ${rv.dias} dias`;
  const tip = rv.n === 1 ? `Revisão vencida ${quando}` : `${rv.n} revisões vencidas (a mais antiga ${quando})`;
  return `<span class="ed-sinal-rev" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}"></span>`;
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
export function anelMini(pct, { tamanho = 28, traco = 3, cor = "" } = {}) {
  const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const r = (tamanho - traco) / 2, c = 2 * Math.PI * r, cx = tamanho / 2;
  return `<svg class="ed-anel${cor ? " ed-anel-" + cor : ""}" viewBox="0 0 ${tamanho} ${tamanho}" width="${tamanho}" height="${tamanho}" aria-hidden="true">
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
  atualizarProntoTopico(raiz, t); // E10: concluído não fica «pronto»; reaberto com tudo feito volta a ficar
  const porId = new Map(st.topicos.map((x) => [x.id, x]));
  let ix = null; // M6: o índice só é montado se algum cabeçalho de disciplina precisar do balão novo
  raiz.querySelectorAll("[data-conta-tops]").forEach((el) => {
    const ids = el.getAttribute("data-conta-tops").split(",");
    if (!ids.includes(id)) return;
    const tops = ids.map((x) => porId.get(x)).filter(Boolean);
    // E5 (D20): o cabeçalho conta AULAS; os tópicos estão só no balão, e só eles mudam com o ✓ do tópico.
    if (el.hasAttribute("data-conta-so-tip")) {
      const c = store.coberturaDeTopicos(tops); const pct = c.total ? Math.round((c.concluidos / c.total) * 100) : 0;
      el.setAttribute("data-tip", (el.getAttribute("data-tip") || "").replace(/Tópicos: \d+ de \d+ concluídos \(\d+%\)/, `Tópicos: ${c.concluidos} de ${c.total} concluídos (${pct}%)`));
      return;
    }
    const c = el.getAttribute("data-conta-regra") === "bruta"
      ? { concluidos: tops.filter((x) => x.concluido).length, total: tops.length }
      : store.coberturaDeTopicos(tops);
    const pct = c.total ? Math.round((c.concluidos / c.total) * 100) : 0;
    const num = el.querySelector(".ed-num") || el;
    num.textContent = `${c.concluidos}/${c.total}`;
    const barra = el.querySelector(".ed-cab-barra > i");
    if (barra) barra.style.width = pct + "%";
    if (el.getAttribute("data-conta-tip") === "disc") { ix = ix || indiceTopicos(store); el.setAttribute("data-tip", tipDisciplina(store, tops, ix)); return; }
    if (el.hasAttribute("data-tip") && el.getAttribute("data-conta-tip") !== "fixo") el.setAttribute("data-tip", el.getAttribute("data-tip").replace(/^\d+ de \d+/, `${c.concluidos} de ${c.total}`).replace(/\(\d+%\)/, `(${pct}%)`));
  });
}

// ---------------------------------------------------------------- filtro (Frente 73, E4)
// Busca sem acento e sem caixa: «prescricao» acha «Prescrição».
export function normBusca(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
// M2: lacunas como filtros prontos, com contagens locais (sem IA). Tópico «Não cai» fica fora de
// todas. `ehAlto(t)`: relevância Alta ou Altíssima (a régua da pílula, que mora em edital.js).
export function lacunasTopicos(st, ix, ehAlto, tops = st.topicos) {
  const altos = new Set(), semQuestoes = new Set(), semAula = new Set();
  const comAula = new Set();
  for (const a of st.aulas || []) for (const id of a.topicoIds || []) comAula.add(id);
  for (const t of tops) {
    if (t.naoCai) continue;
    const ac = ix.acervo(t.id);
    if (ehAlto(t) && !ac.materiais) altos.add(t.id);
    if (!ac.questoes) semQuestoes.add(t.id);
    if ((st.aulas || []).length && !comAula.has(t.id)) semAula.add(t.id);
  }
  return { altos, semQuestoes, semAula: (st.aulas || []).length ? semAula : null };
}
export const LACUNAS_ROTULO = { altos: "Altos sem material", semQuestoes: "Sem questões", semAula: "Sem aula do cursinho" };

// ---------------------------------------------------------------- teclado (D23 e N4)
// A lista é UMA parada de Tab: só um controle dela tem tabindex=0 (o último usado); ↑↓ andam entre
// as linhas (cabeçalhos e tópicos), na mesma coluna; ←→ entre os controles da linha (✓, nome,
// pílula, ···); Home/End vão à primeira e à última. Espaço e Enter são os do próprio botão.
// No cabeçalho, o ··· vem logo depois do nome. Vale para as três vistas (`.ed-lista`).
const SEL_LINHA = ".ed-cab, .ed-linha";
function itensDaLinha(linha) {
  const todos = [...linha.querySelectorAll("button, summary, a[href], input:not([type=hidden])")]
    .filter((el) => !el.closest(".doc-mais-pop, .ed-mais-pop, [role=menu]") && !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true" && !el.closest(".ed-grupo-corpo[hidden]"))
    .filter((el) => el.closest(SEL_LINHA) === linha);
  if (!linha.classList.contains("ed-cab")) return todos;
  // Cabeçalho: nome, depois o ···, depois o resto (ex.: «Painel»).
  const tog = todos.filter((el) => el.matches(".ed-cab-tog"));
  const mais = todos.filter((el) => el.matches(".ed-col-acao summary"));
  return [...tog, ...mais, ...todos.filter((el) => !tog.includes(el) && !mais.includes(el))];
}
function linhasVisiveis(lista) {
  return [...lista.querySelectorAll(SEL_LINHA)].filter((l) => !l.closest(".ed-grupo-corpo[hidden]") && l.offsetParent !== null);
}
function normalizarParadas(lista) {
  const linhas = linhasVisiveis(lista);
  let ativo = lista.querySelector("[data-ed-ativo]");
  if (ativo && !linhas.some((l) => l.contains(ativo))) { ativo.removeAttribute("data-ed-ativo"); ativo = null; }
  for (const l of lista.querySelectorAll(SEL_LINHA)) for (const el of itensDaLinha(l)) el.setAttribute("tabindex", "-1");
  if (!ativo && linhas.length) { ativo = itensDaLinha(linhas[0])[0]; if (ativo) ativo.setAttribute("data-ed-ativo", ""); }
  if (ativo) ativo.setAttribute("tabindex", "0");
}
function ativar(lista, el) {
  lista.querySelectorAll("[data-ed-ativo]").forEach((x) => { x.removeAttribute("data-ed-ativo"); x.setAttribute("tabindex", "-1"); });
  el.setAttribute("data-ed-ativo", ""); el.setAttribute("tabindex", "0"); el.focus();
}
export function ligarTecladoLista(raiz) {
  for (const lista of raiz.querySelectorAll(".ed-lista")) {
    if (lista.__edTeclado) { normalizarParadas(lista); continue; }
    lista.__edTeclado = true;
    normalizarParadas(lista);
    // Conteúdo que entra depois (grupo aberto, corpo adiado, ✓ trocado) também perde as paradas extras.
    let pendente = false;
    new MutationObserver(() => { if (pendente) return; pendente = true; queueMicrotask(() => { pendente = false; normalizarParadas(lista); }); })
      .observe(lista, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    lista.addEventListener("focusin", (e) => {
      const el = e.target; const linha = el.closest?.(SEL_LINHA);
      if (!linha || !itensDaLinha(linha).includes(el)) return;
      if (!el.hasAttribute("data-ed-ativo")) { lista.querySelectorAll("[data-ed-ativo]").forEach((x) => { x.removeAttribute("data-ed-ativo"); x.setAttribute("tabindex", "-1"); }); el.setAttribute("data-ed-ativo", ""); el.setAttribute("tabindex", "0"); }
    });
    lista.addEventListener("keydown", (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target; const linha = el.closest?.(SEL_LINHA);
      if (!linha || el.closest(".doc-mais-pop, .ed-mais-pop, [role=menu]")) return;
      const itens = itensDaLinha(linha); const col = itens.indexOf(el);
      if (col < 0) return;
      let alvo = null;
      if (e.key === "ArrowRight") alvo = itens[col + 1];
      else if (e.key === "ArrowLeft") alvo = itens[col - 1];
      else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        const linhas = linhasVisiveis(lista); const i = linhas.indexOf(linha);
        const j = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : linhas.length - 1;
        const destino = linhas[j];
        if (destino) { const it = itensDaLinha(destino); alvo = it[Math.min(col, it.length - 1)] || it[0]; }
      } else return;
      e.preventDefault();
      if (alvo) ativar(lista, alvo);
    });
  }
}

// ---------------------------------------------------------------- aproveitamento (Frente 73, E6)
// O % de aproveitamento de um tópico, com a cor do semáforo único (N1: cor só com APROV_MIN_COR
// questões). Mesma peça na Estrutura, no Dossiê e no painel da disciplina.
export function apSeloHTML(ap) {
  const erradas = ap.feitas - ap.acertos;
  const tip = ap.pct === null ? "Sem questões respondidas neste tópico." : `Aproveitamento: ${ap.acertos} certas · ${erradas} erradas · ${ap.feitas} no total${ap.cor ? "" : `. Com ${APROV_MIN_COR} questões, a cor passa a valer`}`;
  return `<span class="ed-ap ed-sem ed-sem-${ap.cor || "na"}" data-tip="${esc(tip)}">${ap.pct === null ? "—" : ap.pct + "%"}</span>`;
}

// ---------------------------------------------------------------- caminho (A8)
// «Edital › Direito Civil › Tópico», à esquerda, acima do título. Cada nível com `acao` é clicável;
// o último é a página atual. Mesma peça no painel da disciplina e no dossiê do tópico.
export function caminhoHTML(niveis) {
  const itens = niveis.filter(Boolean);
  return `<nav class="ed-caminho" aria-label="Caminho">${itens.map((n, i) => {
    const ultimo = i === itens.length - 1;
    const el = ultimo || !n.acao
      ? `<span class="ed-caminho-atual"${ultimo ? ' aria-current="page"' : ""}>${esc(n.rotulo)}</span>`
      : `<button type="button" class="ed-caminho-item" data-action="${esc(n.acao)}"${n.tip ? ` data-tip="${esc(n.tip)}"` : ""}>${esc(n.rotulo)}</button>`;
    return el + (ultimo ? "" : `<span class="ed-caminho-sep" aria-hidden="true">${icone("chevron-right")}</span>`);
  }).join("")}</nav>`;
}

// ---- Impressão por vista (F73 E7: A23, D22, N15, N28) ----------------------------------------------
// Cada vista imprime o que mostra, com o filtro e a ordem da tela. Uma seção por disciplina; o título e as
// cinco primeiras linhas não se separam numa quebra de página (a lista longa não corta a disciplina logo
// no começo). As células são texto puro: o papel sai claro em qualquer tema.
export const PRINT_CHK = (on) => `<span class="print-chk${on ? " on" : ""}" aria-label="${on ? "concluído" : "pendente"}">${on ? "✓" : ""}</span>`;
export function printTabela({ colunas, linhas }) {
  if (!linhas.length) return "";
  const th = colunas.map((c) => `<th${c.n ? ' class="n"' : ""}${c.w ? ` style="width:${c.w}"` : ""}>${esc(c.rot)}</th>`).join("");
  const tr = (cels) => `<tr>${cels.map((c, i) => `<td${colunas[i] && colunas[i].n ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`;
  const ini = linhas.slice(0, 5).map(tr).join(""), resto = linhas.slice(5).map(tr).join("");
  return `<table class="print-tab"><thead><tr>${th}</tr></thead><tbody class="print-ini">${ini}</tbody>${resto ? `<tbody>${resto}</tbody>` : ""}</table>`;
}
export function printSecao(titulo, meta, corpo) {
  return `<section class="print-disc"><h2>${esc(titulo)}${meta ? ` <span class="print-meta">${esc(meta)}</span>` : ""}</h2>${corpo || `<p class="print-meta">Sem tópicos.</p>`}</section>`;
}
// A linha que diz o recorte impresso (filtro e ordem), para o papel explicar a si mesmo.
export function printRecorte(partes) {
  const p = partes.filter(Boolean);
  return p.length ? `<p class="print-recorte">${esc(p.join(" · "))}</p>` : "";
}

// ---------------------------------------------------------------- subitens (Frente 73, E10, M4)
// O nome na linha (a 1ª parte, quando os subitens saem do nome) e o ✓ do tópico, que fica em «pronto»
// quando todos os subitens estão feitos e o tópico ainda não (padrão D4: contorno, balão, sem janela).
export const TIP_TOPICO_PRONTO = "Todos os subitens concluídos: concluir o tópico?";
export { nomeNaLinha };
// O balão do nome: com a linha mostrando só a 1ª parte, o nome inteiro vem primeiro.
export function tipNomeLinha(t, base) {
  return nomeNaLinha(t) !== t.nome && base !== t.nome ? `${t.nome}\n${base}` : base;
}
// O detalhe da linha com o «3/9» na frente («3/9 · Estudado 2× · ontem»).
export function detalheComSubitens(t, detalhe) {
  const sub = subitensLinhaHTML(t);
  // O «·» vai preso à palavra seguinte: quebrando a linha (celular), ele abre a de baixo, como no resto do detalhe.
  return sub && detalhe ? `${sub} ·&nbsp;${detalhe}` : sub || detalhe;
}
export function checkTopico(t, { acao = "done-top", classe = "" } = {}) {
  const pr = progressoSubitens(t);
  const pronto = !t.concluido && pr && pr.feitos === pr.total;
  return checkConcluido({ on: !!t.concluido, rotulo: t.nome, acao, dados: { id: t.id }, classe, estado: pronto ? "pronto" : "", tip: pronto ? TIP_TOPICO_PRONTO : "" });
}
// A lista de subitens: cada linha é um ✓ (o mesmo do tópico) e o nome. Serve ao «3/9» da linha e ao
// dossiê do tópico.
export function listaSubitensHTML(t) {
  return subitensDe(t).map((x) => `<button type="button" class="ed-sub-item${x.feito ? " is-done" : ""}" data-action="sub-marcar" data-top="${esc(t.id)}" data-sub="${esc(x.id)}" role="checkbox" aria-checked="${!!x.feito}">
      <span class="chk-concluir${x.feito ? " on" : ""}" aria-hidden="true">${icone("check")}</span><span class="ed-sub-nome">${esc(x.nome)}</span>
    </button>`).join("");
}
// O «3/9» no detalhe da linha: abre a lista ali mesmo, sem sair da tela; ela fica aberta enquanto o
// usuário marca (data-fica) e fecha por fora ou pelo Esc, como os menus.
export function subitensLinhaHTML(t) {
  const pr = progressoSubitens(t);
  if (!pr) return "";
  const tip = `${pr.feitos} de ${pr.total} subitens concluídos`;
  // A lista entra no DOM só ao abrir (adiado, como os menus ···): o edital grande não carrega
  // milhares de botões fechados, e ela sai com o estado do momento.
  const pop = () => `<div class="doc-mais-pop ed-sub-pop" data-fica role="group" aria-label="${esc(`Subitens de ${nomeNaLinha(t)}`)}">${listaSubitensHTML(t)}</div>`;
  return `<details class="doc-mais ed-sub" data-id="${esc(t.id)}" data-adiado="${adiar(pop)}">
      <summary class="ed-sub-cont${pr.feitos === pr.total ? " is-todos" : ""}" data-tip="${esc(tip)}" aria-label="${esc(`Subitens: ${tip}`)}"><span class="ed-num">${pr.feitos}/${pr.total}</span>${icone("chevron-down")}</summary>
    </details>`;
}
// Depois de marcar um subitem: a lista, o «3/9», o ✓ do tópico e a seção do dossiê mudam no lugar.
export function atualizarSubitens(raiz, store, topicoId) {
  const t = store.get().topicos.find((x) => x.id === topicoId);
  if (!t) return;
  const pr = progressoSubitens(t);
  const porId = new Map(subitensDe(t).map((x) => [x.id, x]));
  raiz.querySelectorAll(`.ed-sub-item[data-top="${CSS.escape(topicoId)}"]`).forEach((b) => {
    const x = porId.get(b.getAttribute("data-sub"));
    if (!x) return;
    b.classList.toggle("is-done", !!x.feito); b.setAttribute("aria-checked", String(!!x.feito));
    b.querySelector(".chk-concluir")?.classList.toggle("on", !!x.feito);
  });
  if (!pr) return;
  const tip = `${pr.feitos} de ${pr.total} subitens concluídos`;
  raiz.querySelectorAll(`.ed-sub[data-id="${CSS.escape(topicoId)}"] > .ed-sub-cont, .ddx-sub-cont[data-id="${CSS.escape(topicoId)}"]`).forEach((c) => {
    const n = c.querySelector(".ed-num"); if (n) n.textContent = `${pr.feitos}/${pr.total}`;
    c.classList.toggle("is-todos", pr.feitos === pr.total);
    if (c.hasAttribute("data-tip")) c.setAttribute("data-tip", tip);
    if (c.hasAttribute("aria-label")) c.setAttribute("aria-label", `Subitens: ${tip}`);
  });
  atualizarProntoTopico(raiz, t);
}
export function atualizarProntoTopico(raiz, t) {
  const pr = progressoSubitens(t);
  const pronto = !t.concluido && !!pr && pr.feitos === pr.total;
  raiz.querySelectorAll(`.chk-concluir[data-id="${CSS.escape(t.id)}"][data-action="done-top"], .chk-concluir.ddx-titulo-chk[data-top="${CSS.escape(t.id)}"]`).forEach((b) => {
    b.classList.toggle("is-pronto", pronto);
    if (pronto) b.setAttribute("data-tip", TIP_TOPICO_PRONTO); else if (b.getAttribute("data-tip") === TIP_TOPICO_PRONTO) b.removeAttribute("data-tip");
  });
}

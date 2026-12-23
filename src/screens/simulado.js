// Simulado cronometrado — em dois formatos ('mc' múltipla escolha | 'ce' Certo/Errado),
// recebidos de pratica.js. Diferente do Treino: é cronometrado, mostra o gabarito só no
// final e é COMPOSTO POR MATÉRIA (cotas: X questões de cada disciplina), como uma prova
// real. Tem modos rápidos, tempo sugerido, embaralho das alternativas e resultado por
// matéria. Cada resposta vira tentativa (Caderno de Erros + Diagnóstico).
import { abrirDadosConcurso } from "./concurso-dados.js";
import { dicaInfo, bindActions, toast, vazio, confirmar, escolher, seloBadge, imprimir, pedirNumero , plural, ativarCountUp, skeletonDoc, md, abrirJanelaFluxo, escolherTopico, campoEscolhaHTML } from "../ui.js";
import { esc, fmtMMSS, fmtTempo, pct } from "../util.js";
import { icone } from "../icones.js";
import { comentarSimulado } from "../ia-provider.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao } from "../revisao-lote.js";
import { limiteChecagem, resumoRevisaoCegaLote } from "../questoes-conferencia.js";
import { resumoRevisaoIA } from "../revisao-ia.js";
import { aplicarInclusaoNoSimulado } from "../simulado-inclusao.js";

// Count-up da nota-herói só na 1ª pintura do resultado por sessão (não re-anima a cada
// re-render, ex.: ao ligar/desligar a correção Cebraspe).
let notaAnimou = false;
import { addQuestoesBotaoHTML, addQuestoesPanelHTML, ligarAddQuestoesArquivo, addQuestoesHandlers, statusQuestao } from "./questoes-add.js";
import { focoShellHTML, focoChromeKey, teclaDoControle } from "./foco-quiz.js";
import { letrasNaOrdem } from "../letras-ordem.js";
import { faixaMentor } from "./edital-pecas.js";
import { posRespostaHTML as pecaPosResposta, acoesPosResposta, ligarPosResposta } from "../pos-resposta.js";

// Estado independente por formato.
function novoSS() {
  return { cfg: { status: "todas", material: "", topico: "", prova: "", cotas: {}, tempoMin: 0, embaralhar: false }, addState: { aberto: false }, sim: null };
}
const SS = { mc: novoSS(), ce: novoSS() };
const STATUS_NOME = { todas: "Todas as questões", pendente: "Só as pendentes", errei: "Só as que errei", acertei: "Só as que acertei", fracos: "Pontos fracos (errei + pendentes)" };
let formatoAtivo = "mc";

// A prova em andamento vivia SÓ em variável de módulo: um F5 no meio, ou o recarregamento
// automático do service worker, apagava respostas, embaralho e tempo decorrido sem aviso.
// Vai para o `sessionStorage` (e não `localStorage`): a prova pertence a esta aba e a esta
// sessão de estudo; ressuscitá-la semanas depois, noutra aba, seria pior que perdê-la.
const SIM_KEY = (formato) => `mentor_simulado_v1_${formato}`;
function salvarSim(formato) {
  try {
    const sim = SS[formato] && SS[formato].sim;
    if (!sim) return void sessionStorage.removeItem(SIM_KEY(formato));
    // `intervalId` é handle do timer desta montagem: guardá-lo faria a retomada tentar limpar
    // um timer que não existe mais.
    const { intervalId, ...resto } = sim;
    sessionStorage.setItem(SIM_KEY(formato), JSON.stringify(resto));
  } catch (_) {} // sessionStorage indisponível (modo restrito): a prova segue só em memória
}
function restaurarSim(formato) {
  try {
    const txt = sessionStorage.getItem(SIM_KEY(formato));
    if (!txt) return;
    const sim = JSON.parse(txt);
    if (!sim || !Array.isArray(sim.questaoIds) || !sim.questaoIds.length) return;
    // Volta PAUSADA: o tempo de parede correu enquanto a página estava fora do ar, e
    // descontá-lo em silêncio daria uma prova que "perdeu" minutos sem explicação.
    SS[formato].sim = { ...sim, intervalId: null, pausado: true, pausadoDesde: sim.pausadoDesde || Date.now() };
  } catch (_) {}
}
restaurarSim("mc");
restaurarSim("ce");

// Gate do pool do simulado: questão do formato certo e NÃO anulada (anuladas ficam fora
// da prática e da pontuação — não têm gabarito válido).
const ehDoFormato = (q, formato) => !q.anulada && (formato === "ce" ? q.formato === "ce" : q.formato !== "ce");

// Disciplina (matéria) de uma questão, via tópico. Sem tópico/disciplina → "sem".
function discKey(st, q) {
  const t = q.topicoId ? st.topicos.find((x) => x.id === q.topicoId) : null;
  return t && t.disciplinaId ? t.disciplinaId : "sem";
}
function nomeDisc(st, key) {
  if (key === "sem") return "Sem disciplina";
  const d = st.disciplinas.find((x) => x.id === key);
  return d ? d.nome : "Sem disciplina";
}

// Pool base do formato, respeitando SITUAÇÃO e (novo) o filtro por MATERIAL/TÓPICO de origem.
// `cfg` pode ser a string de status (retrocompat) ou {status, material, topico}.
function poolBase(st, formato, cfg) {
  const c = typeof cfg === "string" ? { status: cfg } : (cfg || {});
  const status = c.status || "todas";
  return st.questoes.filter((q) => {
    if (!ehDoFormato(q, formato)) return false;
    if (c.material && !(q.fonte && q.fonte.tipo === "documento" && q.fonte.id === c.material)) return false;
    if (c.topico && q.topicoId !== c.topico) return false;
    if (c.prova && (q.provaId !== c.prova || q.anulada)) return false; // v0.30d: a prova importada inteira
    if (status === "todas") return true;
    const s = statusQuestao(st, q);
    if (status === "fracos") return s === "errei" || s === "pendente";
    return s === status;
  });
}
// Materiais que têm questões deste formato (para o seletor "por material").
function materiaisComQuestoes(st, formato) {
  const ids = new Set();
  for (const q of st.questoes) if (ehDoFormato(q, formato) && q.fonte && q.fonte.tipo === "documento" && q.fonte.id) ids.add(q.fonte.id);
  return [...ids].map((id) => st.documentos.find((d) => d.id === id)).filter(Boolean);
}
// Tópicos de um material que têm questões deste formato.
function topicosDoMaterial(st, formato, docId) {
  const ids = new Set();
  for (const q of st.questoes) if (ehDoFormato(q, formato) && q.fonte && q.fonte.id === docId && q.topicoId) ids.add(q.topicoId);
  return [...ids].map((id) => st.topicos.find((t) => t.id === id)).filter(Boolean);
}

// Disponível por matéria (para a tabela de cotas). Ordena por nome; "Sem matéria" por último.
function composicaoDisponivel(st, formato, cfg) {
  const base = poolBase(st, formato, cfg);
  const mapa = new Map();
  for (const q of base) {
    const k = discKey(st, q);
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(q);
  }
  return [...mapa.entries()]
    .map(([key, qs]) => ({ key, nome: nomeDisc(st, key), disp: qs.length, peso: relevanciaDisc(st, key) }))
    .sort((a, b) => {
      const sa = a.key === "sem", sb = b.key === "sem";
      if (sa !== sb) return sa ? 1 : -1;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
}

// Relevância agregada da matéria = soma dos pesos (relevância "mais cai") dos seus tópicos.
function relevanciaDisc(st, key) {
  if (key === "sem") return 0;
  return st.topicos.filter((t) => t.disciplinaId === key).reduce((a, t) => a + (t.peso || 0), 0);
}

// Monta a lista final de questões a partir das cotas (X de cada matéria), embaralhada.
// `c`: a configuração a usar (o Rápido e o Formato da prova passam a própria, sem o filtro do Personalizado).
function montarPorCotas(st, formato, ss, c = ss.cfg) {
  const base = poolBase(st, formato, c);
  const porDisc = new Map();
  for (const q of base) {
    const k = discKey(st, q);
    if (!porDisc.has(k)) porDisc.set(k, []);
    porDisc.get(k).push(q);
  }
  let escolhidas = [];
  for (const [k, qs] of porDisc) {
    const cota = Math.max(0, c.cotas[k] || 0);
    if (cota > 0) escolhidas = escolhidas.concat(embaralhar(qs).slice(0, cota));
  }
  return embaralhar(escolhidas);
}

function totalCotas(ss) {
  return Object.values(ss.cfg.cotas || {}).reduce((a, n) => a + (Math.max(0, n) || 0), 0);
}

// Revisão das questões geradas pela IA antes de gravar e incluir no simulado (reusa src/revisao-lote.js).
const LETRA_REV = (i) => String.fromCharCode(65 + i);
function nomeTopicoSim(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return d ? `${d.nome} · ${t.nome}` : t.nome;
}
function abrirRevisaoSimulado(app, formato, ss, lote) {
  const { store } = app;
  const ce = formato === "ce";
  const principais = (lote.itens || []).map((q) => ({ ...q, ...(ce ? { certo: q.gabarito === 0 } : {}), _extra: false }));
  const extras = (lote.extras || []).map((q) => ({ ...q, ...(ce ? { certo: q.gabarito === 0 } : {}), _extra: true }));
  const itens = [...principais, ...extras];
  if (!itens.length) return;
  const pv = novoPv();
  let confirmando = false;

  const ad = (st) => {
    const nomeTop = (id) => { const t = id && st.topicos.find((x) => x.id === id); return t ? nomeTopicoSim(st, t) : ""; };
    const linha = (q, i, { modo, espiado }) => {
      const enun = (q.enunciado || "").trim();
      const alts = q.alternativas || [];
      const nome = nomeTop(q.topicoId);
      const topico = st.topicos.length
        ? `<button type="button" class="pv-chip pv-chip-acao${nome ? "" : " is-vazio"}" data-action="sim-rev-top" data-i="${i}" data-tip="Trocar o tópico">${icone("tag")} ${nome ? esc(nome) : "Sem tópico"}</button>`
        : "";
      const tagExtra = q._extra ? `<span class="pv-chip">extra</span>` : "";
      const tagNivel = q.nivel ? `<span class="pv-chip">${esc(q.nivel)}</span>` : "";
      const rc = q.geracao && q.geracao.revisaoCega;
      const tagRev = rc && rc.status === "sinalizada"
        ? `<span class="pv-chip pv-chip-aviso" data-tip="${esc(rc.motivo || "Ponto sinalizado pela revisão cruzada heurística")}">${icone("triangle-alert")} Conferir (revisão heurística)</span>`
        : "";
      let resposta = "";
      if (!ce) {
        const lista = (comCerta) => `<ol class="pv-alts">${alts.map((a, ai) => `<li class="${comCerta && ai === q.gabarito ? "is-certa" : ""}"><b>${LETRA_REV(ai)}</b> <span>${esc(a || "")}</span>${comCerta && ai === q.gabarito ? ` ${icone("check")}` : ""}</li>`).join("")}</ol>`;
        const ver = `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "eye-off" : "eye")} ${espiado ? "Ocultar gabarito" : modo === "uma" ? "Ver gabarito" : "Ver alternativas e gabarito"}</button>`;
        resposta = modo === "uma" || espiado ? `${lista(espiado)}${ver}` : ver;
      } else {
        const ver = `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "eye-off" : "eye")} ${espiado ? "Ocultar gabarito" : "Ver gabarito"}</button>`;
        resposta = espiado
          ? `<div class="pv-gab-ce"><span class="pv-chip ${q.certo ? "is-certo" : "is-errado"}">${q.certo ? "Certo" : "Errado"}</span>${q.justificativa ? `<span class="pv-just">${esc(q.justificativa)}</span>` : ""}</div>${ver}`
          : ver;
      }
      return `${pvTexto(enun ? esc(enun) : `<span class="pv-muted">(${ce ? "sem afirmação" : "sem enunciado"})</span>`, i, modo)}
        ${topico || tagExtra || tagNivel || tagRev ? `<div class="pv-meta">${topico}${tagExtra}${tagNivel}${tagRev}</div>` : ""}
        ${resposta}`;
    };
    const editor = (q) => {
      if (ce) {
        return `<label class="pv-campo"><span>Afirmação</span><textarea class="pv-inp" data-k="enunciado" rows="3">${esc(q.enunciado || "")}</textarea></label>
          <div class="pv-campo"><span>Gabarito</span><div class="seg pv-seg" role="group" aria-label="Gabarito">
            <button type="button" class="${q.certo ? "on" : ""}" data-ce="C" aria-pressed="${!!q.certo}">Certo</button>
            <button type="button" class="${!q.certo ? "on" : ""}" data-ce="E" aria-pressed="${!q.certo}">Errado</button></div></div>
          <label class="pv-campo"><span>Justificativa (opcional)</span><textarea class="pv-inp" data-k="justificativa" rows="2">${esc(q.justificativa || "")}</textarea></label>`;
      }
      const alts = (q.alternativas || []).length ? q.alternativas : ["", ""];
      return `<label class="pv-campo"><span>Enunciado</span><textarea class="pv-inp" data-k="enunciado" rows="4">${esc(q.enunciado || "")}</textarea></label>
        <div class="pv-campo"><span>Alternativas <em class="pv-muted">: toque na letra da correta</em></span>
          <ul class="pv-alts-ed">${alts.map((a, ai) => `<li><button type="button" class="pv-letra${ai === q.gabarito ? " on" : ""}" data-gab="${ai}" aria-pressed="${ai === q.gabarito}" aria-label="Marcar ${LETRA_REV(ai)} como correta">${LETRA_REV(ai)}</button><input class="pv-inp" data-k="alt" value="${esc(a || "")}" /></li>`).join("")}</ul>
        </div>
        <label class="pv-campo"><span>Justificativa (opcional)</span><textarea class="pv-inp" data-k="justificativa" rows="2">${esc(q.justificativa || "")}</textarea></label>`;
    };
    const lerEditor = (el, q) => {
      const v = (k) => el.querySelector(`[data-k="${k}"]`)?.value ?? "";
      q.enunciado = v("enunciado");
      q.justificativa = v("justificativa");
      if (ce) {
        q.certo = (el.querySelector("[data-ce].on")?.dataset.ce || (q.certo ? "C" : "E")) === "C";
        q.gabarito = q.certo ? 0 : 1;
      } else {
        q.alternativas = [...el.querySelectorAll('[data-k="alt"]')].map((x) => x.value);
        const on = el.querySelector("[data-gab].on");
        q.gabarito = on ? +on.dataset.gab : null;
      }
    };
    return {
      singular: ce ? "item" : "questão",
      plural: ce ? "itens" : "questões",
      masc: ce,
      verbo: "Incluir no simulado",
      legenda: () => {
        const lm = lote.loteMeta || {};
        const rev = lm.revisaoIA ? resumoRevisaoIA(lm.revisaoIA) : resumoRevisaoCegaLote(lm.revisaoCega);
        return `${limiteChecagem(lote.comFonte !== false, !!(lm.revisaoIA && lm.revisaoIA.executada))}${rev ? ` ${rev}` : ""}${extras.length ? ` Extras válidas (${extras.length}) vêm desmarcadas; marque se quiser incluí-las.` : ""}`;
      },
      foraInicial: (q) => !!q._extra,
      titulo: (q) => q.enunciado,
      atencao: (q) => {
        if (!(q.enunciado || "").trim()) return ce ? "Sem afirmação" : "Sem enunciado";
        if (ce) return "";
        if ((q.alternativas || []).filter((a) => (a || "").trim()).length < 2) return "Menos de 2 alternativas";
        if (q.gabarito == null) return "Sem gabarito";
        return "";
      },
      linha,
      editor,
      lerEditor,
      rotuloPe: (n) => (confirmando ? "Incluindo…" : `Incluir ${plural(n, ce ? "item" : "questão", ce ? "itens" : "questões")} no simulado`),
      podeAceitar: (inc) => !confirmando && inc.length > 0,
      ferramentas: () => st.topicos.length ? `<button type="button" class="lnk pv-lnk" data-action="sim-rev-top-todas">${icone("tag")} Tópico para ${ce ? "todos" : "todas"}</button>` : "",
    };
  };

  abrirJanelaFluxo({
    titulo: ce ? "Revisar itens antes de incluir no simulado" : "Revisar questões antes de incluir no simulado",
    tamanho: "lg",
    render: (corpo) => {
      const st = store.get();
      const adapt = ad(st);
      corpo.innerHTML = pvHTML(itens, pv, adapt, {
        descartar: "sim-rev-cancelar", aceitar: "sim-rev-confirmar",
      });
      corpo.querySelectorAll(".pv-editor").forEach((ed) => {
        ed.addEventListener("click", (e) => {
          const b = e.target.closest("[data-gab], [data-ce]");
          if (!b) return;
          const sel = b.dataset.gab !== undefined ? "[data-gab]" : "[data-ce]";
          ed.querySelectorAll(sel).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
        });
      });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => ({ itens, pv, ad: ad(store.get()) }), rerender, corpo }),
      "sim-rev-top": async (el) => {
        const idx = +el.dataset.i;
        const q = itens[idx];
        if (!q) return;
        const t = await escolherTopico(store.get(), "Vincular a qual tópico?", { atual: q.topicoId || "", semTopico: true });
        if (t === null) return;
        q.topicoId = t || null;
        rerender();
      },
      "sim-rev-top-todas": async () => {
        const t = await escolherTopico(store.get(), `Tópico para ${ce ? "todos os itens" : "todas as questões"} desta revisão`, { semTopico: true });
        if (t === null) return;
        itens.forEach((q) => { q.topicoId = t || null; });
        rerender();
      },
      "sim-rev-cancelar": () => fechar(),
      "sim-rev-confirmar": async () => {
        if (confirmando) return;
        const adapt = ad(store.get());
        pvSalvarEdicao(corpo, itens, pv, adapt);
        const escolhidas = pvIncluidos(itens, pv);
        if (!escolhidas.length) return toast("Marque ao menos uma questão para incluir.", "erro");
        confirmando = true;
        rerender();
        const res = await store.confirmarQuestoesRevisadas(escolhidas, {
          formato,
          loteMeta: lote.loteMeta,
          geracaoId: lote.geracaoId,
          geracaoRotulo: lote.geracaoRotulo,
        });
        if (!res || !res.ok) {
          confirmando = false;
          rerender();
          return toast("Não consegui salvar as questões agora. Tente de novo.", "erro");
        }
        const { avisos, adicionadas } = aplicarInclusaoNoSimulado(ss.cfg, res.gravadas, store.get(), formato, { composicaoFn: composicaoDisponivel, discKeyFn: discKey });
        fechar();
        app.refresh();
        const sufixo = avisos.length ? ` (${avisos.join("; ")}).` : ".";
        toast(`${plural(adicionadas, ce ? "item incluído" : "questão incluída", ce ? "itens incluídos" : "questões incluídas")} no simulado${sufixo}`, "ok");
      },
    }),
  });
}

// Tempo decorrido da prova por RELÓGIO DE PAREDE (segundos). Antes o timer somava ticks
// de setInterval (1s): aba em segundo plano é "throttled" pelo navegador e subcontava,
// e sair da tela "pausava" a prova sem querer. Agora: agora − iniciadoEm − pausas.
// Com a prova pausada (pausadoDesde ativo), o valor fica congelado no instante da pausa.
function tempoDecorrido(sim) {
  const agora = sim.pausadoDesde || Date.now();
  return Math.max(0, Math.floor((agora - sim.iniciadoEm - (sim.pausadoMs || 0)) / 1000));
}
// Tempo sugerido: ~3 min por questão de múltipla escolha, ~2 min por item Certo/Errado.
function tempoSugerido(total, formato) {
  return total * (formato === "ce" ? 2 : 3);
}

// Distribui N itens entre matérias proporcional a um peso, respeitando o disponível (max).
function distribuir(N, itens) {
  const res = {};
  // Peso de cada matéria: a relevância do edital; se NENHUMA tem relevância, o disponível. Antes
  // a matéria sem relevância entrava com o disponível como peso, mas o total só somava as
  // relevâncias: as frações passavam de 1 e as cotas passavam de N (pedia 33, vinham 36).
  const temPeso = itens.some((i) => i.peso > 0);
  const pesoDe = (i) => (temPeso ? Math.max(0, i.peso || 0) : i.max);
  const pesoTotal = itens.reduce((a, i) => a + pesoDe(i), 0) || 1;
  const comFrac = itens.map((i) => {
    const ideal = (pesoDe(i) / pesoTotal) * N;
    const base = Math.min(i.max, Math.floor(ideal));
    return { key: i.key, max: i.max, base, frac: ideal - Math.floor(ideal) };
  });
  let restante = N;
  comFrac.forEach((i) => { res[i.key] = i.base; restante -= i.base; });
  comFrac.sort((a, b) => b.frac - a.frac);
  let idx = 0, guard = 0;
  while (restante > 0 && comFrac.some((i) => res[i.key] < i.max) && guard < 100000) {
    const i = comFrac[idx % comFrac.length];
    if (res[i.key] < i.max) { res[i.key]++; restante--; }
    idx++; guard++;
  }
  return res;
}

export default function renderSimulado(root, app, formato = "mc") {
  formatoAtivo = formato;
  const { store } = app;
  const st = store.get();
  // v0.30d: tarefa «Simulado: prova X» do plano (ou o atalho abaixo) abre já filtrado pela prova.
  if (app.params && app.params.simProva) {
    const ss0 = SS[formato];
    if (!ss0.sim) { ss0.cfg.prova = app.params.simProva; ss0.cfg.material = ""; ss0.cfg.topico = ""; ss0.cfg.status = "todas"; ss0.cfg.cotas = {}; ss0.cfg.provaCheia = true; ss0.cfg.planoN = 0; }
    app.params.simProva = null;
  } else if (app.params && app.params.simN) {
    // Simulado do banco proposto pelo plano: N questões pela relevância do edital (o mesmo
    // «Pelo edital»), todo o banco deste formato; a linha de status diz de onde veio.
    const ss0 = SS[formato];
    if (!ss0.sim) { ss0.cfg.prova = ""; ss0.cfg.material = ""; ss0.cfg.topico = ""; ss0.cfg.status = "todas"; ss0.cfg.cotas = {}; ss0.cfg.provaCheia = false; ss0.cfg.planoN = Number(app.params.simN) || 0; }
    app.params.simN = null;
  }
  if (app.params) app.params.simFormato = null;
  const ss = SS[formato];
  if (ss.sim && ss.sim.resultado) return renderResultado(root, app, st, formato);
  if (ss.sim && ss.sim.pausado) return renderPausado(root, app, formato); // prova pausada (Esc → "Pausar e continuar depois")
  if (ss.sim) return renderEmAndamento(root, app, st, formato);
  return renderSetup(root, app, st, formato);
}

// ---------- Configuração ----------
function renderSetup(root, app, st, formato) {
  const ss = SS[formato];
  const cfg = ss.cfg;
  // Guard: se o material filtrado não tem mais questões deste formato, limpa o filtro.
  const matComQ = materiaisComQuestoes(st, formato);
  if (cfg.material && !matComQ.some((d) => d.id === cfg.material)) { cfg.material = ""; cfg.topico = ""; }
  const topsMat = cfg.material ? topicosDoMaterial(st, formato, cfg.material) : [];
  if (cfg.topico && !topsMat.some((t) => t.id === cfg.topico)) cfg.topico = "";
  // Prova importada ainda não feita (v0.30d): atalho para fazê-la inteira como simulado.
  const provaNF = app.store.provaNaoFeita ? app.store.provaNaoFeita() : null;
  const provaNFaqui = provaNF && provaNF.qs.some((q) => ehDoFormato(q, formato)) ? provaNF : null;
  const provaAtual = cfg.prova ? (st.provas || []).find((p) => p.id === cfg.prova) : null;
  if (cfg.prova && !provaAtual) { cfg.prova = ""; cfg.provaCheia = false; }
  const comp = composicaoDisponivel(st, formato, cfg);
  if (cfg.provaCheia) { comp.forEach((c) => (cfg.cotas[c.key] = c.disp)); cfg.provaCheia = false; }
  // Do plano: distribui as N questões da tarefa (limitadas ao disponível) uma vez. A linha de
  // status fica enquanto o total for o do plano; mexeu nas cotas, ela some.
  if (cfg.planoN) {
    const disp = comp.reduce((a, c) => a + c.disp, 0), n = Math.min(cfg.planoN, disp);
    cfg.cotas = distribuir(n, comp.map((c) => ({ key: c.key, peso: c.peso, max: c.disp })));
    cfg.planoInfo = { n, previsto: cfg.planoN, disp };
    cfg.planoN = 0;
  }
  const pi = cfg.planoInfo && !cfg.prova && totalCotas(ss) === cfg.planoInfo.n ? cfg.planoInfo : null;
  if (!pi) cfg.planoInfo = null;
  const planoAviso = pi ? `Simulado da semana, do seu plano: <b>${pi.n}</b> ${pi.n === 1 ? "questão" : "questões"} de todo o banco, distribuídas pela relevância do edital${pi.n < pi.previsto ? ` (o plano previa ${pi.previsto}; há ${pi.disp} disponíveis)` : ""}. Ajuste as cotas abaixo se quiser.` : "";
  const total = totalCotas(ss);
  const sugestao = tempoSugerido(total, formato);
  const rotTotal = (n) => (n === 1 ? "questão" : "questões");

  // Simulado RÁPIDO (1 clique): N = min(20, disponível) distribuídas pela relevância do
  // edital (mesmos helpers do "Pelo edital": distribuir + tempoSugerido), início direto.
  // Auditoria F74 (defeito 1): o Rápido e o Formato da prova são «sem configurar nada». Usam o banco todo,
  // nunca o filtro do Personalizado (que fica escondido quando a tabela fecha).
  const cfgLivre = { ...cfg, status: "todas", material: "", topico: "", prova: "", cotas: {} };
  const compLivre = composicaoDisponivel(st, formato, cfgLivre);
  const dispTotal = compLivre.reduce((a, c) => a + c.disp, 0);
  const nRapido = Math.min(20, dispTotal);
  const minRapido = tempoSugerido(nRapido, formato);
  const temPesoEdital = compLivre.some((c) => c.peso > 0);
  // F74 E6 (D-74m) e decisão de 23/12/2026: «Formato da prova». Vale o número de questões e a duração dos
  // dados do concurso, distribuídos pelos pesos do edital. Vazios, a reserva é a prova importada: a não feita
  // vai inteira; senão, o tamanho da prova mais recente neste formato. Sem duração, o tempo sugerido do motor.
  const dadosC = st.concurso || {};
  // D3 (usuário, 23/12/2026): com o formato da prova escolhido, o número e a duração só valem na aba dele.
  const fmtConcOk = !dadosC.formatoProva || dadosC.formatoProva === formato;
  const numConc = fmtConcOk ? Number(dadosC.numQuestoes) || 0 : 0, durConc = fmtConcOk ? Number(dadosC.duracaoMin) || 0 : 0;
  const provaModelo = numConc ? null : (() => {
    if (provaNFaqui) return { prova: provaNFaqui.prova, qs: provaNFaqui.qs.filter((q) => ehDoFormato(q, formato)), inteira: true };
    const provas = [...(st.provas || [])].sort((a, b) => String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")));
    for (const p of provas) { const qs = st.questoes.filter((q) => q.provaId === p.id && !q.anulada && ehDoFormato(q, formato)); if (qs.length) return { prova: p, qs, inteira: false }; }
    return null;
  })();
  const nFormato = numConc ? Math.min(numConc, dispTotal) : provaModelo ? (provaModelo.inteira ? provaModelo.qs.length : Math.min(provaModelo.qs.length, dispTotal)) : 0;
  const minFormato = nFormato ? (durConc ? (numConc && nFormato < numConc ? Math.max(1, Math.round((durConc * nFormato) / numConc)) : durConc) : tempoSugerido(nFormato, formato)) : 0;
  const fmtDur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}` : `${m} min`);
  const descFormato = numConc
    ? `<b>${nFormato}</b> ${rotTotal(nFormato)}${nFormato < numConc ? ` (a sua prova tem ${numConc}; é o que há disponível)` : ", como a sua prova"}, pelos pesos do edital · <b>${durConc ? fmtDur(minFormato) : `~${minFormato} min`}</b>.`
    : provaModelo
      ? `${provaModelo.inteira ? `A prova <b>${esc(app.store._tituloProva(provaModelo.prova))}</b> inteira, que você ainda não fez: <b>${nFormato}</b> ${rotTotal(nFormato)}` : `<b>${nFormato}</b> ${rotTotal(nFormato)}, o tamanho da prova <b>${esc(app.store._tituloProva(provaModelo.prova))}</b>, pelos pesos do edital`} · <b>${durConc ? fmtDur(minFormato) : `~${minFormato} min`}</b>. <button type="button" class="lnk" data-action="sim-formato-dados">Informar o tamanho da sua prova</button>`
      : "";
  const mostrarTabela = !!(cfg.personalizar || pi || provaAtual || !nRapido);
  // F74 E9 (§10): o Mentor sugere o próximo simulado pelos pontos fracos (errei + pendentes). Só monta: o aluno começa.
  const compFracos = composicaoDisponivel(st, formato, { ...cfg, status: "fracos", prova: "" });
  const nFracos = Math.min(20, compFracos.reduce((a, c) => a + c.disp, 0));
  const faixaSim = nFracos >= 5 && !provaAtual && !pi ? faixaMentor([{ tipo: "proposta", html: `Próximo simulado sugerido: <b>${nFracos}</b> ${rotTotal(nFracos)} dos seus pontos fracos (as que você errou e as que ainda não respondeu) · ~<b>${tempoSugerido(nFracos, formato)} min</b>.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="sim-sugerido">Montar</button>` }]) : "";

  const totalFormato = st.questoes.filter((q) => ehDoFormato(q, formato)).length;
  const abrirEstudioDoSimulado = () => {
    abrirSeletorEscopo(app, {
      tipo: formato === "ce" ? "ce" : "questoes",
      titulo: formato === "ce" ? "Gerar itens Certo/Errado para o simulado" : "Gerar questões para o simulado",
      fixarFormato: true,
      docId: cfg.material || "",
      focoTopicoId: cfg.material ? (cfg.topico || null) : null,
      topicoId: cfg.material ? null : (cfg.topico || null),
      revisarAntesDeGravar: true,
      aoConcluirRevisao: (lote) => abrirRevisaoSimulado(app, formato, ss, lote),
    });
  };

  const escolhasHTML = nRapido
    ? `<div class="sim-escolhas" role="group" aria-label="Como montar o simulado">
        <section class="card sim-escolha">
          <h3 class="sim-escolha-tit">${icone("zap")} Rápido</h3>
          <p class="sim-escolha-desc"><b>${nRapido}</b> ${rotTotal(nRapido)} ${temPesoEdital ? "pela relevância do seu edital" : "pelas suas disciplinas"} · ~<b>${minRapido} min</b>. Sem configurar nada.</p>
          <button class="btn ${mostrarTabela ? "btn-soft" : "btn-primary"}" data-action="sim-rapido" data-tip="Monta e inicia a prova num toque.">${icone("play")} Começar</button>
        </section>
        <section class="card sim-escolha">
          <h3 class="sim-escolha-tit">${icone("file-text")} Formato da prova</h3>
          ${nFormato
            ? `<p class="sim-escolha-desc">${descFormato}</p>
               <button class="btn btn-soft" data-action="sim-formato">${icone("play")} Começar</button>`
            : `<p class="sim-escolha-desc">Informe o número de questões e a duração da sua prova nos dados do concurso, ou importe uma prova anterior em Questões.</p>
               <div class="sim-escolha-acoes"><button class="btn btn-ghost" data-action="sim-formato-dados">Informar a prova</button><button class="btn btn-ghost" data-action="sim-ir-importar">Importar uma prova</button></div>`}
        </section>
        <section class="card sim-escolha${mostrarTabela ? " on" : ""}">
          <h3 class="sim-escolha-tit">${icone("sliders-horizontal")} Personalizado</h3>
          <p class="sim-escolha-desc">Você escolhe quantas questões de cada disciplina, o filtro e o tempo.</p>
          <button class="btn btn-ghost" data-action="sim-personalizar" aria-expanded="${mostrarTabela}">${mostrarTabela ? "Esconder a tabela" : "Montar"}</button>
        </section>
      </div>`
    : "";

  root.innerHTML = `
    ${faixaSim}
    ${escolhasHTML}
    <section class="card sim-setup-card"${mostrarTabela ? "" : " hidden"}>
      <header class="sim-setup-head">
        <div>
          <h3>${nRapido ? "Personalizar a prova" : "Monte sua prova"}</h3>
          <p class="muted small">Escolha <b>quantas questões de cada disciplina</b>, como numa prova real. É cronometrado e o gabarito só aparece ao finalizar.</p>
        </div>
        ${totalFormato ? `<div class="sim-setup-acoes">${addQuestoesBotaoHTML(ss.addState.aberto, formato)}<button class="btn btn-ghost btn-sm" data-action="sim-gerar-ia" data-tip="Abre o Estúdio no formato e contexto deste simulado, com revisão antes de incluir.">Gerar com IA ✦</button></div>` : ""}
      </header>

      ${
        comp.length || st.questoes.filter((q) => ehDoFormato(q, formato)).length
          ? `<div class="sim-atalhos">
              <span class="sim-atalhos-lbl">Preencher rápido</span>
              <div class="sim-atalhos-chips">
                <button class="sim-chip" data-action="modo-tudo" data-tip="Usa todas as questões que você já cadastrou, de todas as disciplinas.">${icone("clipboard-list")} Todas</button>
                <button class="sim-chip" data-action="modo-edital" data-tip="Sorteia N questões distribuídas pela relevância do edital.">${icone("target")} Pelo edital</button>
                <button class="sim-chip" data-action="modo-aleatorio" data-tip="Sorteia N questões aleatórias entre as disciplinas.">${icone("dices")} Aleatória</button>
                <button class="sim-chip" data-action="modo-fracos" data-tip="Foca no que você errou ou ainda não respondeu.">${icone("bandage")} Pontos fracos</button>
                ${provaNFaqui && cfg.prova !== provaNFaqui.prova.id ? `<button class="sim-chip" data-action="modo-prova" data-id="${provaNFaqui.prova.id}" data-tip="Faz a prova importada inteira, que você ainda não respondeu.">${icone("file-text")} Prova não feita: ${esc(app.store._tituloProva(provaNFaqui.prova))}</button>` : ""}
              </div>
              <button class="lnk sim-modo-limpar" data-action="modo-limpar" data-tip="Zera as cotas.">limpar</button>
            </div>

            ${planoAviso ? `<p class="sim-prova-ativa sim-plano-ativo" role="status">${icone("calendar-days")} <span>${planoAviso}</span></p>` : ""}
            ${provaAtual ? `<p class="sim-prova-ativa" role="status">${icone("file-text")} <span>Só as questões da prova <b>${esc(app.store._tituloProva(provaAtual))}</b>.</span> <button class="lnk" data-action="modo-prova-sair">Usar todo o banco</button></p>` : ""}
            <details class="sim-filtros"${cfg.status !== "todas" || cfg.material ? " open" : ""}>
            <summary>${icone("list-filter")} Filtrar: <b>${esc({ todas: "todas as questões", pendente: "só pendentes", errei: "só as que errei", acertei: "só as que acertei", fracos: "pontos fracos" }[cfg.status] || "todas as questões")}</b>${cfg.material ? ` · <b>${esc((matComQ.find((d) => d.id === cfg.material) || {}).titulo || "material")}</b>` : ""}</summary>
            <div class="sim-situacao">
              ${campoEscolhaHTML({ acao: "sim-status", rotulo: "Considerar", texto: STATUS_NOME[cfg.status] || STATUS_NOME.todas })}
              ${matComQ.length ? campoEscolhaHTML({ acao: "sim-material", rotulo: "Material", texto: cfg.material ? ((matComQ.find((d) => d.id === cfg.material) || {}).titulo || "") : "", vazio: "Todos os materiais" }) : ""}
              ${cfg.material && topsMat.length ? campoEscolhaHTML({ acao: "sim-mat-topico", rotulo: "Tópico", texto: cfg.topico ? ((topsMat.find((t) => t.id === cfg.topico) || {}).nome || "") : "", vazio: "Todos do material" }) : ""}
            </div>
            </details>`
          : ""
      }

      ${
        comp.length
          ? `<div class="sim-cotas">
              <div class="sim-cotas-head"><span>Disciplina</span><span>Disponíveis</span><span>No simulado</span></div>
              ${comp
                .map((c) => {
                  const v = Math.min(c.disp, Math.max(0, cfg.cotas[c.key] || 0));
                  return `<div class="sim-cota-row ${v > 0 ? "ativa" : ""}" data-row="${esc(c.key)}">
                      <span class="sim-cota-nome">${esc(c.nome)}</span>
                      <span class="sim-cota-disp"><span class="num">${c.disp}</span> ${c.disp === 1 ? "questão" : "questões"}</span>
                      <span class="sim-cota-set">
                        <input type="number" class="sim-cota" data-disc="${esc(c.key)}" min="0" max="${c.disp}" value="${v}" placeholder="0" aria-label="Quantas de ${esc(c.nome)} (há ${c.disp} disponíveis)" />
                        <span class="sim-cota-de">de ${c.disp}</span>
                        <button class="lnk" data-action="cota-max" data-disc="${esc(c.key)}" data-tip="Usar todas desta disciplina">tudo</button>
                      </span>
                    </div>`;
                })
                .join("")}
            </div>`
          : (function () {
              // Tem questões do formato, mas nenhuma nessa situação? Vazio de filtro.
              if (totalFormato) {
                return vazio("Nada nessa situação\nNenhuma das suas questões se enquadra no filtro acima. Troque em \"Considerar\" para montar a prova.", "", icone("dices"));
              }
              // Estado vazio sem duplicar CTAs com o cabeçalho: os dois botões ficam apenas aqui, com mesmo peso.
              const rotAdd = formato === "ce" ? "Adicionar itens C/E" : "Adicionar questões";
              const cta = `<div class="sim-vazio-acoes"><button class="btn btn-add" data-action="toggle-addq">${rotAdd}</button><button class="btn btn-add" data-action="sim-gerar-ia">${icone("sparkles")} Gerar com IA</button></div>`;
              return vazio("Cadastre questões para montar o simulado\nO simulado é montado a partir das suas questões. Adicione, importe de uma prova, ou gere com a IA.", cta, icone("notebook-pen"));
            })()
      }

      ${
        comp.length
          ? `<div class="sim-rodape">
              <label class="sim-tempo-campo" for="sim-tempo">Tempo <span class="muted">(min · 0 = sem limite)</span>
                <input id="sim-tempo" type="number" min="0" max="600" value="${cfg.tempoMin}" />
              </label>
              ${total ? `<span class="muted small sim-tempo-sug">Sugestão <b>${sugestao} min</b> · <button class="lnk" data-action="usar-tempo">usar</button></span>` : ""}
              <label class="sim-embaralhar" ${formato === "ce" ? "style='display:none'" : ""}><input type="checkbox" id="sim-embaralhar" ${cfg.embaralhar ? "checked" : ""} /> Embaralhar as alternativas</label>
            </div>

            <div class="sim-iniciar">
              <div class="sim-iniciar-resumo">
                <span class="sim-total"><b>${total}</b> ${rotTotal(total)} ${total === 1 ? "selecionada" : "selecionadas"}</span>
                <span class="muted small sim-como">${dicaInfo("O gabarito só aparece ao finalizar. Os erros vão para o Caderno de Erros e o tempo para o Acompanhamento.", { assunto: "o simulado" })} Como funciona o simulado</span>
              </div>
              <button class="btn btn-primary btn-lg" data-action="iniciar" ${total ? "" : "disabled"}>${icone("play")} Iniciar${total ? ` · ${total} ${rotTotal(total)}` : ""}</button>
            </div>`
          : ""
      }
    </section>`;

  // Cotas: salvar sem re-render (evita perder o foco enquanto digita); atualiza o total ao vivo.
  root.querySelectorAll(".sim-cota").forEach((inp) =>
    inp.addEventListener("input", () => {
      const k = inp.getAttribute("data-disc");
      const max = parseInt(inp.getAttribute("max"), 10) || 0;
      let v = parseInt(inp.value, 10);
      if (isNaN(v)) v = 0;
      v = Math.max(0, Math.min(max, v));
      cfg.cotas[k] = v;
      inp.closest(".sim-cota-row")?.classList.toggle("ativa", v > 0);
      atualizarTotal(root, ss);
    })
  );
  root.querySelector("#sim-tempo")?.addEventListener("input", (e) => {
    cfg.tempoMin = Math.max(0, parseInt(e.target.value, 10) || 0);
  });
  root.querySelector("#sim-embaralhar")?.addEventListener("change", (e) => {
    cfg.embaralhar = e.target.checked;
  });
  ligarAddQuestoesArquivo(root, app, formato);

  bindActions(root, {
    ...addQuestoesHandlers(root, app, ss.addState, formato, { aoGerarIA: abrirEstudioDoSimulado }),
    "sim-gerar-ia": abrirEstudioDoSimulado,
    "cota-max": (el) => {
      const k = el.getAttribute("data-disc");
      const c = comp.find((x) => x.key === k);
      if (c) cfg.cotas[k] = c.disp;
      app.refresh();
    },
    "modo-tudo": () => {
      comp.forEach((c) => (cfg.cotas[c.key] = c.disp));
      app.refresh();
    },
    "modo-limpar": () => {
      cfg.cotas = {};
      app.refresh();
    },
    "modo-prova": (el) => {
      cfg.prova = el.getAttribute("data-id"); cfg.material = ""; cfg.topico = ""; cfg.status = "todas"; cfg.cotas = {}; cfg.provaCheia = true;
      app.refresh();
    },
    "modo-prova-sair": () => {
      cfg.prova = ""; cfg.cotas = {}; cfg.provaCheia = false;
      app.refresh();
    },
    "modo-fracos": () => {
      cfg.status = "fracos";
      const comp2 = composicaoDisponivel(st, formato, { ...cfg, status: "fracos" });
      cfg.cotas = {};
      comp2.forEach((c) => (cfg.cotas[c.key] = c.disp));
      app.refresh();
    },
    "modo-aleatorio": async () => {
      // O filtro do Personalizado vale para a tabela: conta e distribui pelo que ele deixa (reauditoria F74, R1).
      const dispTotal = comp.reduce((a, c) => a + c.disp, 0);
      if (!dispTotal) return toast("Nada disponível para sortear.", "erro");
      const n = await pedirNumero("Quantas questões no simulado (sorteadas entre as disciplinas)?", { padrao: Math.min(20, dispTotal), min: 1, max: dispTotal, rotuloOk: "Distribuir" });
      if (!n) return;
      const dist = distribuir(n, comp.map((c) => ({ key: c.key, peso: c.disp, max: c.disp })));
      cfg.cotas = dist;
      app.refresh();
    },
    "modo-edital": async () => {
      // O filtro do Personalizado vale para a tabela: conta e distribui pelo que ele deixa (reauditoria F74, R1).
      const dispTotal = comp.reduce((a, c) => a + c.disp, 0);
      if (!dispTotal) return toast("Nada disponível para sortear.", "erro");
      const temPeso = comp.some((c) => c.peso > 0);
      const n = await pedirNumero(temPeso ? "Quantas questões (distribuídas pela relevância do edital)?" : "Sem relevância no edital ainda: vou distribuir pelo disponível. Quantas questões?", { padrao: Math.min(20, dispTotal), min: 1, max: dispTotal, rotuloOk: "Distribuir" });
      if (!n) return;
      const dist = distribuir(n, comp.map((c) => ({ key: c.key, peso: c.peso, max: c.disp })));
      cfg.cotas = dist;
      app.refresh();
    },
    "usar-tempo": () => {
      cfg.tempoMin = tempoSugerido(totalCotas(ss), formato);
      app.refresh();
    },
    iniciar: () => {
      const escolhidas = montarPorCotas(st, formato, ss);
      if (!escolhidas.length) return toast("Defina ao menos uma cota maior que zero.", "erro");
      iniciarProva(escolhidas, cfg.tempoMin);
    },
    "sim-status": async () => {
      const v = await escolher("Quais questões considerar", Object.entries(STATUS_NOME).map(([value, label]) => ({ value, label })), { semBusca: true });
      if (v == null) return;
      cfg.status = v; app.refresh();
    },
    "sim-material": async () => {
      const v = await escolher("Montar a prova com as questões de qual material?", [{ value: "", label: "Todos os materiais" }, ...matComQ.map((d) => ({ value: d.id, label: d.titulo }))], { lista: true });
      if (v == null) return;
      cfg.material = v; cfg.topico = ""; cfg.cotas = {}; app.refresh();
    },
    "sim-mat-topico": async () => {
      const v = await escolher("Qual tópico do material?", [{ value: "", label: "Todos do material" }, ...topsMat.map((t) => { const d = st.disciplinas.find((x) => x.id === t.disciplinaId); return { value: t.id, label: t.nome, desc: d ? d.nome : "" }; })], { lista: true });
      if (v == null) return;
      cfg.topico = v; cfg.cotas = {}; app.refresh();
    },
    "sim-sugerido": () => {
      cfg.status = "fracos"; cfg.material = ""; cfg.topico = ""; cfg.prova = "";
      cfg.cotas = distribuir(nFracos, compFracos.map((c) => ({ key: c.key, peso: c.peso || c.disp, max: c.disp })));
      cfg.tempoMin = tempoSugerido(nFracos, formato);
      cfg.personalizar = true;
      app.refresh();
      setTimeout(() => document.querySelector(".sim-setup-card")?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
    },
    "sim-personalizar": () => { cfg.personalizar = !mostrarTabela; app.refresh(); },
    "sim-ir-importar": () => app.navigate("questoes"),
    "sim-formato-dados": () => abrirDadosConcurso(app, { foco: "numQuestoes", motivo: "O “Formato da prova” do Simulado usa o número de questões e a duração." }),
    "sim-formato": () => {
      if (!nFormato) return toast("Nada disponível para montar o simulado.", "erro");
      if (provaModelo && provaModelo.inteira) { cfg.tempoMin = minFormato; return iniciarProva(provaModelo.qs, minFormato); }
      cfgLivre.cotas = distribuir(nFormato, compLivre.map((c) => ({ key: c.key, peso: c.peso, max: c.disp })));
      const escolhidas = montarPorCotas(st, formato, ss, cfgLivre);
      if (!escolhidas.length) return toast("Nada disponível para montar o simulado.", "erro");
      cfg.tempoMin = minFormato;
      iniciarProva(escolhidas, minFormato);
    },
    // 1 clique: cotas pelo edital (distribuir) + tempo sugerido, e a prova já começa.
    "sim-rapido": () => {
      if (!nRapido) return toast("Nada disponível para montar o simulado.", "erro");
      cfgLivre.cotas = distribuir(nRapido, compLivre.map((c) => ({ key: c.key, peso: c.peso, max: c.disp })));
      cfg.tempoMin = minRapido;
      const escolhidas = montarPorCotas(st, formato, ss, cfgLivre);
      if (!escolhidas.length) return toast("Nada disponível para montar o simulado.", "erro");
      iniciarProva(escolhidas, minRapido);
    },
  });

  // Início comum (botão Iniciar e Simulado rápido): monta o estado da prova e re-renderiza.
  function iniciarProva(escolhidas, tempoMin) {
    const ordens = {};
    if (cfg.embaralhar && formato !== "ce") {
      for (const q of escolhidas) ordens[q.id] = embaralhar(q.alternativas.map((_, i) => i));
    }
    // Tempo por relógio de parede: iniciadoEm + pausadoMs acumulado (ver tempoDecorrido).
    // _ultimoMarco = timestamp da última navegação/resposta (tempoSeg por questão);
    // tempos = segundos gastos em cada questão respondida (vai para registrarTentativa).
    ss.sim = { questaoIds: escolhidas.map((q) => q.id), respostas: {}, ordens, iniciadoEm: Date.now(), pausadoMs: 0, pausadoDesde: null, _ultimoMarco: Date.now(), tempos: {}, target: (tempoMin || 0) * 60, intervalId: null, resultado: null, focoIdx: 0 };
    notaAnimou = false; // novo simulado → a nota do resultado volta a animar (o guard é por prova, não por sessão do app)
    app.refresh();
  }
}

// Atualiza o total e o tempo sugerido sem re-render completo (preserva foco nos inputs).
function atualizarTotal(root, ss) {
  const total = totalCotas(ss);
  const rot = total === 1 ? "questão" : "questões";
  const elTotal = root.querySelector(".sim-total");
  if (elTotal) elTotal.innerHTML = `<b>${total}</b> ${rot} ${total === 1 ? "selecionada" : "selecionadas"}`;
  const btn = root.querySelector('[data-action="iniciar"]');
  if (btn) {
    btn.innerHTML = `${icone("play")} Iniciar${total ? ` · ${total} ${rot}` : ""}`;
    btn.disabled = !total;
  }
}

// Alternativas para responder durante o simulado (sem gabarito). `ordem` = ordem de
// exibição (embaralho); cada botão guarda o índice ORIGINAL em data-i.
function altsSimHTML(q, formato, respostaAtual, ordem) {
  if (formato === "ce") {
    return `<div class="ce-opcoes">
      ${[0, 1].map((i) => `<button class="ce-btn sim-alt ${respostaAtual === i ? "selected" : ""}" data-action="responder" data-q="${q.id}" data-i="${i}">${i === 0 ? "Certo" : "Errado"}<kbd class="alt-key">${i === 0 ? "C" : "E"}</kbd></button>`).join("")}
    </div>`;
  }
  const ordemExib = ordem || q.alternativas.map((_, i) => i);
  return ordemExib
    .map((orig, pos) => `<button class="alt alt-btn sim-alt ${respostaAtual === orig ? "selected" : ""}" data-action="responder" data-q="${q.id}" data-i="${orig}"><span class="alt-letra">${letra(pos)}</span> <span class="alt-txt">${esc(q.alternativas[orig])}</span>${pos < 6 ? `<kbd class="alt-key">${pos + 1}</kbd>` : ""}</button>`)
    .join("");
}

// ---------- Em andamento (Modo Foco imersivo: uma questão por vez) ----------
function renderEmAndamento(root, app, st, formato) {
  const ss = SS[formato];
  const sim = ss.sim;
  const questoes = sim.questaoIds.map((id) => st.questoes.find((q) => q.id === id)).filter(Boolean);
  const temLimite = sim.target > 0;
  const total = questoes.length;
  if (sim.focoIdx == null) sim.focoIdx = 0;
  sim.focoIdx = Math.max(0, Math.min(sim.focoIdx, total - 1));

  root.innerHTML = simOverlayHTML(sim, questoes, formato, temLimite);

  // O setInterval agora só RE-PINTA o display: o tempo real vem de tempoDecorrido()
  // (relógio de parede), então aba throttled ou re-render não atrasam o cronômetro.
  function pintaTimer() {
    const el = root.querySelector(".sim-timer");
    const decorrido = tempoDecorrido(sim);
    if (el) el.textContent = temLimite ? fmtMMSS(Math.max(0, sim.target - decorrido)) : fmtMMSS(decorrido);
  }
  function tick() {
    pintaTimer();
    if (temLimite && sim.target - tempoDecorrido(sim) <= 0) {
      toast("Tempo esgotado! Corrigindo…");
      finalizar();
    }
  }
  if (!sim.intervalId) sim.intervalId = setInterval(tick, 1000);

  function pararTimer() {
    if (sim.intervalId) clearInterval(sim.intervalId);
    sim.intervalId = null;
  }

  // Troca a questão exibida SEM re-render da tela (só o overlay, fade) — não "mexe a tela".
  function trocar(idx) {
    sim._ultimoMarco = Date.now(); // navegou → zera o marco do tempoSeg por questão
    sim.focoIdx = Math.max(0, Math.min(idx, total - 1));
    const foco = root.querySelector(".fc-foco");
    const novoHTML = simOverlayHTML(sim, questoes, formato, temLimite, "fade");
    if (!foco) return;
    // Troca só o CONTEÚDO (não o elemento .fc-foco), senão ele re-dispara a animação de entrada
    // (animation: fq-fade) e o overlay "pisca" (parece fechar e reabrir).
    const tmp = document.createElement("div");
    tmp.innerHTML = novoHTML;
    const novoFoco = tmp.querySelector(".fc-foco");
    if (novoFoco) foco.replaceChildren(...Array.from(novoFoco.childNodes));
    else foco.outerHTML = novoHTML;
  }

  function finalizar() {
    pararTimer();
    const { store } = app;
    const decorrido = tempoDecorrido(sim); // tempo final por relógio de parede
    let acertos = 0;
    const itens = sim.questaoIds.map((qId) => {
      const q = st.questoes.find((x) => x.id === qId);
      const escolha = sim.respostas[qId];
      const respondida = escolha !== undefined;
      const acertou = respondida && escolha === q.gabarito;
      if (acertou) acertos += 1;
      const tent = respondida ? store.registrarTentativa({ questaoId: qId, escolha, tempoSeg: (sim.tempos && sim.tempos[qId]) || 0 }) : null;
      // Onda 6: a tentativa registrada aqui identifica a resposta «de agora»: o erro ganha o comentário automático (em fila).
      return { q, escolha, respondida, acertou, tentId: tent ? tent.id : null, tentData: tent ? tent.data : null };
    });
    sim.resultado = { itens, acertos, total: sim.questaoIds.length, respondidas: Object.keys(sim.respostas).length, tempoSeg: decorrido };
    salvarSim(formato);
    if (decorrido > 0) store.registrarSessao({ fase: "A", topicoId: null, tempoSeg: decorrido });
    // Auto-registra no histórico de Simulados (uma vez). Erros = respondidas − acertos;
    // brancos = total − respondidas. Guarda também o desempenho por disciplina.
    if (!sim.registrado) {
      sim.registrado = true;
      const porDisc = {};
      for (const it of itens) {
        const t = it.q && it.q.topicoId ? st.topicos.find((x) => x.id === it.q.topicoId) : null;
        const d = t ? st.disciplinas.find((x) => x.id === t.disciplinaId) : null;
        const k = d ? d.id : "_sem";
        if (!porDisc[k]) porDisc[k] = { ...(d ? { disciplinaId: d.id } : {}), nome: d ? d.nome : "Sem disciplina", total: 0, acertos: 0, erros: 0 };
        porDisc[k].total++;
        if (it.acertou) porDisc[k].acertos++;
        else if (it.respondida) porDisc[k].erros++;
      }
      const respondidas = sim.resultado.respondidas;
      store.registrarSimulado({
        origem: "app",
        formato,
        total: sim.questaoIds.length,
        acertos,
        erros: respondidas - acertos,
        brancos: sim.questaoIds.length - respondidas,
        tempoSeg: decorrido,
        porDisciplina: Object.values(porDisc),
        questaoIds: sim.questaoIds,
        respostas: { ...sim.respostas },
      });
    }
    app.refresh();
  }

  // Seleção SEM re-render (preserva o cronômetro): marca a alternativa + atualiza o contador
  // "respondidas" e o ponto da questão no mapa, no lugar. SEM correção (só no fim).
  bindActions(root, {
    responder: (el) => {
      const qId = el.getAttribute("data-q");
      const i = parseInt(el.getAttribute("data-i"), 10);
      // tempoSeg por questão: segundos desde a última navegação/resposta (marco).
      // Não conta tempo pausado (o retomar desloca o marco pela duração da pausa).
      if (!sim.pausadoDesde) {
        const agora = Date.now();
        sim.tempos = sim.tempos || {};
        sim.tempos[qId] = (sim.tempos[qId] || 0) + Math.round((agora - sim._ultimoMarco) / 1000);
        sim._ultimoMarco = agora;
      }
      sim.respostas[qId] = i;
      salvarSim(formato); // um F5 no meio da prova não pode apagar a resposta
      root.querySelectorAll(`.sim-alt[data-q="${qId}"]`).forEach((b) => {
        b.classList.toggle("selected", parseInt(b.getAttribute("data-i"), 10) === i);
      });
      const n = Object.keys(sim.respostas).length;
      const pn = root.querySelector(".sim-prog-n");
      if (pn) pn.textContent = n;
      root.querySelector(`.fq-simdot[data-i="${sim.focoIdx}"]`)?.classList.add("resp");
    },
    "foco-anterior": () => trocar(sim.focoIdx - 1),
    "foco-proximo": () => trocar(sim.focoIdx + 1),
    "sim-ir": (el) => trocar(parseInt(el.getAttribute("data-i"), 10)),
    finalizar: async () => {
      const faltando = sim.questaoIds.length - Object.keys(sim.respostas).length;
      if (faltando > 0 && !(await confirmar(`Faltam ${faltando} sem resposta. Finalizar mesmo assim?`))) return;
      finalizar();
    },
    // No foco, "sair" (× / Esc) oferece 3 caminhos: pausar (mantém a prova para retomar
    // depois), descartar (comportamento antigo) ou voltar. O overlay só fecha via
    // app.refresh() (ss.sim decide a tela), então pausar = flag + refresh.
    "sair-foco": async () => {
      const op = await escolher("Sair do simulado?", [
        { label: "Pausar e continuar depois", value: "pausar", cls: "btn-primary" },
        { label: "Descartar a prova", value: "descartar", cls: "btn-danger" },
        { label: "Voltar à prova", value: "voltar" },
      ]);
      if (op === "pausar") {
        pararTimer();
        sim.pausadoDesde = Date.now(); // congela o relógio de parede; retomar soma em pausadoMs
        sim.pausado = true;
        salvarSim(formato);
        app.refresh();
      } else if (op === "descartar") {
        pararTimer();
        ss.sim = null;
        salvarSim(formato);
        app.refresh();
      }
      // "voltar" / fechar fora: nada — a prova continua.
    },
  });

  // Teclado: chrome (Esc sai, ← → navegam) + seleção (1–6 / C·E) + Espaço = próxima.
  function onKey(e) {
    const chrome = focoChromeKey(e, { root });
    if (chrome) return;
    if (teclaDoControle(e, root.querySelector(".fq-palco"))) return; // D5: Enter/Espaço do botão focado
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); root.querySelector('[data-action="foco-proximo"]')?.click(); return; }
    if (root.querySelector(".fq-qalts.ce")) {
      if (e.key === "c" || e.key === "C") { e.preventDefault(); root.querySelector('.fq-qalts [data-i="0"]')?.click(); }
      else if (e.key === "e" || e.key === "E") { e.preventDefault(); root.querySelector('.fq-qalts [data-i="1"]')?.click(); }
      return;
    }
    const idx = { "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5 }[e.key];
    if (idx !== undefined) { e.preventDefault(); root.querySelectorAll('.fq-qalts .sim-alt')[idx]?.click(); }
  }
  document.addEventListener("keydown", onKey);

  // Sair da tela PAUSA a prova. O relógio é de parede (proposital: prova é prova), mas antes
  // isso valia até para quem navegava para outra tela: voltava e tinha perdido meia hora sem
  // ter respondido nada. O cleanup só parava o `setInterval`, que é o desenho da tela, e não
  // o cronômetro da prova.
  return () => {
    pararTimer();
    document.removeEventListener("keydown", onKey);
    if (ss.sim && !ss.sim.resultado && !ss.sim.pausado) {
      ss.sim.pausado = true;
      if (!ss.sim.pausadoDesde) ss.sim.pausadoDesde = Date.now();
      salvarSim(formato);
    }
  };
}

// ---------- Pausado ----------
// Prova pausada (Esc → "Pausar e continuar depois"): mantém ss.sim intacto (respostas,
// tempo decorrido, embaralho) e mostra um cartão de retomada no lugar do setup — assim
// não dá para sobrescrever a prova pausada sem descartá-la de propósito.
function renderPausado(root, app, formato) {
  const ss = SS[formato];
  const sim = ss.sim;
  const total = sim.questaoIds.length;
  const respondidas = Object.keys(sim.respostas).length;
  root.innerHTML = `
    <section class="card foco-hero sim-pausado">
      <div class="foco-eyebrow">Prova pausada</div>
      <p class="foco-desc">Você respondeu <b>${respondidas}</b> de <b>${total}</b> ${total === 1 ? "questão" : "questões"} · <b>${fmtMMSS(tempoDecorrido(sim))}</b> decorridos${sim.target > 0 ? ` (limite ${fmtMMSS(sim.target)})` : ""}. O relógio está congelado. Volta a correr quando você retomar.</p>
      <div class="foco-acoes">
        <button class="btn btn-primary btn-lg" data-action="retomar">${icone("play")} Retomar a prova</button>
        <button class="btn btn-ghost lnk-danger" data-action="descartar-pausado" data-tip="Apaga as respostas desta prova pausada.">${icone("trash-2")} Descartar</button>
      </div>
    </section>`;
  bindActions(root, {
    retomar: () => {
      // Soma a pausa ao acumulado (o relógio de parede "pula" esse trecho) e desloca o
      // marco por questão pela mesma duração, para o tempoSeg não contar a pausa.
      if (sim.pausadoDesde) {
        const pausa = Date.now() - sim.pausadoDesde;
        sim.pausadoMs = (sim.pausadoMs || 0) + pausa;
        sim._ultimoMarco += pausa;
        sim.pausadoDesde = null;
      }
      sim.pausado = false;
      salvarSim(formato);
      app.refresh();
    },
    "descartar-pausado": async () => {
      if (!(await confirmar("Descartar a prova pausada? As respostas serão perdidas."))) return;
      ss.sim = null;
      salvarSim(formato);
      app.refresh();
    },
  });
}

// Overlay do simulado em andamento (shell compartilhado). Uma questão por vez, timer da
// prova + "respondidas X/Y" + botão Finalizar no topo, mapa de questões clicável no rodapé.
function simOverlayHTML(sim, questoes, formato, temLimite, anim = "in") {
  const total = questoes.length;
  const idx = Math.max(0, Math.min(sim.focoIdx || 0, total - 1));
  const q = questoes[idx];
  const respondidas = Object.keys(sim.respostas).length;
  const decorrido = tempoDecorrido(sim);
  const timerTxt = temLimite ? fmtMMSS(Math.max(0, sim.target - decorrido)) : fmtMMSS(decorrido);
  const placarExtra = `
    <div class="fq-chip fq-simtimer ${temLimite ? "lim" : ""}" data-tip="${temLimite ? "Tempo restante da prova" : "Tempo decorrido"}">${icone("clock-3")} <span class="sim-timer">${timerTxt}</span></div>
    <div class="fq-chip fq-simresp" data-tip="Respondidas">${icone("check-check")} <span class="sim-prog-n">${respondidas}</span>/${total}</div>`;
  const acoesExtra = `<button class="fq-chip fq-simfim" data-action="finalizar" data-tip="Finalizar e corrigir a prova">${icone("check")} Finalizar</button>`;
  const ce = formato === "ce";
  const centro = `
    <div class="fq-qcard fq-simcard" data-id="${q.id}">
      <div class="fq-tags">
        <span class="fq-tag">Questão ${idx + 1}</span>
        ${ce ? `<span class="fq-tag fq-tag-ce">Certo ou errado?</span>` : ""}
        ${q.referencia ? `<span class="fq-tag">${esc(q.referencia)}</span>` : ""}
      </div>
      <div class="fq-qenun">${esc(q.enunciado)}</div>
      <div class="fq-qalts ${ce ? "ce" : ""}">${altsSimHTML(q, formato, sim.respostas[q.id], sim.ordens && sim.ordens[q.id])}</div>
      <div class="fc-atalhos muted small">${icone("keyboard")} ${ce ? `<b>C</b> certo · <b>E</b> errado` : `teclas <b>1</b> a <b>${Math.min(q.alternativas.length, 6)}</b> para responder`} · <b>Espaço</b> próxima</div>
    </div>
    <nav class="fq-simmapa" aria-label="Mapa de questões">
      ${questoes.map((qq, i) => {
        const resp = sim.respostas[qq.id] !== undefined;
        return `<button class="fq-simdot ${resp ? "resp" : ""} ${i === idx ? "cur" : ""}" data-action="sim-ir" data-i="${i}" data-tip="Questão ${i + 1}${resp ? " · respondida" : ""}">${i + 1}</button>`;
      }).join("")}
    </nav>`;
  const rodape = ce
    ? `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>C</kbd> certo · <kbd>E</kbd> errado · <kbd>Espaço</kbd> próxima`
    : `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>1</kbd> a <kbd>6</kbd> responder · <kbd>Espaço</kbd> próxima`;
  return focoShellHTML({
    idx, total, anim, crono: false, placar: null, placarExtra, acoesExtra, centro, rodape,
    aria: "Simulado em andamento",
  });
}

// Onda 3a (A-5): a peça pós-resposta em cada questão da correção (comentar, perguntar, anotação, «está errada?»).
// As letras seguem a ordem desta prova (C11). A resposta do simulado não é tentativa: sem chips de motivo.
function pecaCorrecaoHTML(store, q, it, ordem) {
  const ultima = it.respondida ? { escolha: it.escolha, acertou: it.acertou, ...(it.tentId ? { id: it.tentId, data: it.tentData } : {}) } : null;
  return pecaPosResposta(store, q, ultima, { motivo: false, ordem: Array.isArray(ordem) ? ordem : null });
}

// Alternativas na correção (com gabarito). `ordem` = ordem de exibição (embaralho).
function altsCorrecaoHTML(q, formato, it, ordem) {
  if (formato === "ce") {
    return `<div class="ce-opcoes">
      ${[0, 1].map((i) => {
        const cls = i === q.gabarito ? "ce-opt correta" : it.respondida && i === it.escolha ? "ce-opt errada" : "ce-opt";
        const tag = i === q.gabarito ? ` ${icone("check")}` : it.respondida && i === it.escolha ? ` ${icone("x")}` : "";
        return `<div class="${cls}">${i === 0 ? "Certo" : "Errado"}${tag}</div>`;
      }).join("")}
    </div>${q.justificativa ? `<div class="ce-justif"><b>Justificativa:</b> ${esc(q.justificativa)}</div>` : ""}`;
  }
  const ordemExib = ordem || q.alternativas.map((_, i) => i);
  // D7 (estabilidade de 20/12/2026): a justificativa também na múltipla escolha (antes, só no C/E), com as
  // letras que ela cita trazidas para a ordem embaralhada desta prova.
  const justif = q.justificativa ? `<div class="ce-justif"><b>Justificativa:</b> ${esc(letrasNaOrdem(q.justificativa, ordemExib))}</div>` : "";
  return ordemExib
    .map((orig, pos) => {
      let cls = "alt";
      let tag = "";
      if (orig === q.gabarito) { cls = "alt correta"; tag = ` ${icone("check")}`; }
      else if (it.respondida && orig === it.escolha) { cls = "alt errada"; tag = ` ${icone("x")}`; }
      // Onda 2: o porquê de cada alternativa, embaixo dela (com as letras na ordem desta prova).
      const p = Array.isArray(q.porques) ? String(q.porques[orig] || "").trim() : "";
      if (p) return `<div class="${cls} com-porque"><span class="alt-letra">${letra(pos)}</span><span class="alt-corpo"><span class="alt-txt">${esc(q.alternativas[orig])}</span><span class="alt-porque">${esc(letrasNaOrdem(p, ordemExib))}</span></span>${tag}</div>`;
      return `<div class="${cls}"><span class="alt-letra">${letra(pos)}</span> ${esc(q.alternativas[orig])}${tag}</div>`;
    })
    .join("") + justif;
}

// ---------- Resultado ----------
function renderResultado(root, app, st, formato) {
  const ss = SS[formato];
  const r = ss.sim.resultado;
  const { store } = app;

  // Correção estilo Cebraspe (desconto): só faz sentido em Certo/Errado.
  const cebraspeAtivo = formato === "ce" && st.config && st.config.correcaoCebraspe === true;

  // Cálculo de desconto (Cebraspe): cada erro anula um acerto; brancos não contam.
  // erros = respondidas − acertos ; brancos = total − respondidas
  // nota líquida (pontos) = acertos − erros = 2·acertos − respondidas
  const cebErros = r.respondidas - r.acertos;
  const cebBrancos = r.total - r.respondidas;
  const cebLiquidoPts = r.acertos - cebErros; // = 2*acertos - respondidas
  const cebPctLiquido = r.total > 0 ? Math.round((cebLiquidoPts / r.total) * 100) : 0;

  const aproveitamento = pct(r.acertos, r.total);
  const cor = cebraspeAtivo
    ? cebPctLiquido >= 70
      ? "var(--success)"
      : cebPctLiquido >= 50
        ? "var(--warn)"
        : "var(--danger)"
    : aproveitamento >= 70
      ? "var(--success)"
      : aproveitamento >= 50
        ? "var(--warn)"
        : "var(--danger)";

  // Número grande e placar variam conforme o modo de correção.
  const fmtSinal = (v) => (v > 0 ? "+" + v : String(v)); // mostra o sinal (ex.: -12%)
  const notaGrande = cebraspeAtivo ? `${fmtSinal(cebPctLiquido)}%` : `${aproveitamento}%`;
  const notaNegativa = cebraspeAtivo && cebLiquidoPts < 0;
  const placar = cebraspeAtivo
    ? `Líquido: ${cebLiquidoPts} pts (${plural(r.acertos, "acerto", "acertos")} − ${plural(cebErros, "erro", "erros")}) · ${cebBrancos} em branco ${cebBrancos === 1 ? "não conta" : "não contam"}`
    : `${plural(r.acertos, "acerto", "acertos")} · ${plural(r.total - r.acertos, "erro", "erros")} em ${r.total}`;

  // Aproveitamento por matéria.
  const porMat = new Map();
  for (const it of r.itens) {
    const k = discKey(st, it.q);
    if (!porMat.has(k)) porMat.set(k, { nome: nomeDisc(st, k), acertos: 0, total: 0, respondidas: 0 });
    const m = porMat.get(k);
    m.total += 1;
    if (it.respondida) m.respondidas += 1;
    if (it.acertou) m.acertos += 1;
  }
  const mats = [...porMat.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  // Fase 3: erradas desta prova (CTA "Refazer as N erradas" + comentário do Mentor).
  const erradasIds = r.itens.filter((it) => it.respondida && !it.acertou).map((it) => it.q.id);

  // VEREDITO PELA REGRA DO EDITAL, quando o usuário tiver definido grupos e mínimos.
  // Diferença importante em relação ao painel do Acompanhamento: LÁ o app INFERE sua
  // habilidade a partir de tentativas espalhadas por meses, e por isso exige amostra
  // mínima. AQUI ele afirma um FATO sobre esta prova — "neste simulado você ficou
  // abaixo no Bloco III" é verdade mesmo com poucas questões do bloco, porque não é
  // previsão, é o resultado. Por isso a redação fala do simulado, nunca do futuro.
  const vereditoHTML = (() => {
    const grupoDaDisc = new Map(st.disciplinas.map((d) => [d.id, d.grupo || null]));
    const grupoDoTopico = new Map(st.topicos.map((t) => [t.id, grupoDaDisc.get(t.disciplinaId) || null]));
    const acc = new Map();
    for (const it of r.itens) {
      const g = grupoDoTopico.get(it.q.topicoId);
      if (!g) continue;
      if (!acc.has(g)) acc.set(g, { grupo: g, acertos: 0, erros: 0, total: 0 });
      const x = acc.get(g);
      x.total += 1;
      if (it.acertou) x.acertos += 1;
      else if (it.respondida) x.erros += 1;
    }
    if (!acc.size) return "";
    // Auditoria externa (X3): com o desconto Cebraspe, o veredito usa a nota líquida, a mesma do número grande.
    const regra = (st.concurso && st.concurso.regra) || {};
    const grupos = [...acc.values()]
      .map((x) => {
        const p = Math.round(((cebraspeAtivo ? x.acertos - x.erros : x.acertos) / x.total) * 100);
        const min = store.minimoDoGrupo(x.grupo);
        return { ...x, pct: p, min, abaixo: min != null && p < min };
      })
      .sort((a, b) => a.grupo.localeCompare(b.grupo));
    if (!grupos.some((g) => g.min != null) && regra.minGeral == null) return "";
    // D1: com pesos, o mínimo geral vale sobre a nota ponderada (dos grupos desta prova; líquida no Cebraspe).
    const pond = store.ponderarGrupos(grupos);
    const notaRegra = pond != null ? pond : cebraspeAtivo ? cebPctLiquido : aproveitamento;
    const reprovados = grupos.filter((g) => g.abaixo);
    const geralAbaixo = regra.minGeral != null && notaRegra < regra.minGeral;
    const passou = !reprovados.length && !geralAbaixo;
    // Rodada 4 (Antigravity): com pesos e mínimo geral, o grupo que não caiu também deixa a nota ponderada incompleta.
    const fora = store.gruposDisciplinas().filter((g) => !acc.has(g) && (store.minimoDoGrupo(g) != null || (pond != null && regra.minGeral != null)));
    const rotNota = pond != null ? (cebraspeAtivo ? "nota líquida ponderada" : "nota ponderada") : cebraspeAtivo ? "nota líquida" : "média";
    const frase = reprovados.length
      ? `Por esta prova, você <b>não passaria</b>: ${reprovados.map((g) => esc(g.grupo)).join(", ")} ${reprovados.length === 1 ? "ficou" : "ficaram"} abaixo do mínimo.`
      : geralAbaixo
      ? `Os grupos atingiram o mínimo, mas a ${rotNota} (${notaRegra}%) ficou abaixo dos ${regra.minGeral}% exigidos.`
      : fora.length
      ? `Nos grupos que caíram nesta prova, você atingiu o mínimo${regra.minGeral != null ? ` e a ${rotNota} (${notaRegra}%) alcançou os ${regra.minGeral}%` : ""}. Fora dela: ${fora.map((g) => esc(g)).join(", ")}.`
      : `Por esta prova, você <b>passaria</b>: todos os grupos atingiram o mínimo${regra.minGeral != null ? ` e a ${rotNota} (${notaRegra}%) alcançou os ${regra.minGeral}%` : ""}.`;
    const linhas = grupos
      .map(
        (g) => `<li class="rg-linha ${g.min == null ? "" : g.abaixo ? "rg-abaixo" : "rg-ok"}">
          <span class="rg-nome">${esc(g.grupo)}</span>
          <span class="rg-num">${g.pct}%</span>
          <span class="rg-det">${g.acertos}/${g.total}${g.min != null ? ` · <span class="rg-alvo">mín. ${g.min}%</span>` : ""}</span>
        </li>`
      )
      .join("");
    return `<section class="card risco-grupo sim-veredito${passou ? "" : " rg-alerta"}">
      <h3>${icone(passou ? "circle-check" : "triangle-alert")} Pela regra do seu edital</h3>
      <p class="rg-veredito">${frase}</p>
      <ul class="rg-lista">${linhas}</ul>
    </section>`;
  })();

  // Toggle de correção com desconto (somente formato C/E).
  const toggleCebraspeHTML =
    formato === "ce"
      ? `<div class="sim-ceb-toggle">
          <label class="sim-ceb-switch">
            <input type="checkbox" data-action="toggle-cebraspe"${cebraspeAtivo ? " checked" : ""}>
            <span>Correção com desconto (estilo Cebraspe)</span>
          </label>
          ${dicaInfo(`Cada erro anula um acerto; questões em branco não contam.`)}
          <div class="muted small sim-ceb-aviso">Critério específico de bancas que descontam (Cebraspe/Cespe). Nem toda prova C/E usa esse critério.</div>
        </div>`
      : "";

  root.innerHTML = `
    <section class="card sim-resultado">
      <div class="muted small sim-resultado-rotulo">Seu desempenho</div>
      <div class="sim-nota${notaNegativa ? " sim-nota-neg" : ""}" style="color:${cor}"${!notaAnimou && !cebraspeAtivo ? ` data-count="${aproveitamento}" data-suf="%"` : ""}>${notaGrande}</div>
      <div class="sim-placar">${placar}</div>
      <div class="muted small sim-resultado-meta"><span class="num">${r.respondidas}</span>/<span class="num">${r.total}</span> respondidas · <span class="num">${fmtTempo(r.tempoSeg)}</span> <span data-tip="Os erros foram salvos no Caderno de Erros e o tempo no Acompanhamento.">${icone("info")}</span></div>
      ${toggleCebraspeHTML}
      <div class="form-acoes u-center u-mt-16">
        ${erradasIds.length ? `<button class="btn btn-primary btn-lg" data-action="refazer-erradas" data-tip="Refaz só as que você errou, no Modo Foco: o melhor momento é agora.">${icone("repeat-2")} Refazer as ${erradasIds.length} erradas</button>` : ""}
        <button class="btn btn-add btn-lg" data-action="novo">Novo simulado</button>
        <button class="btn btn-ghost" data-action="ir-erros">Ver Caderno de Erros</button>
      </div>
    </section>

    ${vereditoHTML}

    ${app.store.iaDisponivel() ? `<section class="card card-ia sim-mentor">
      <div class="plano-h"><h2 class="mentor-sec-t"><span class="orb orb-sm" aria-hidden="true"></span> O que este simulado diz sobre você</h2></div>
      <div id="sim-mentor-slot">${ss.sim.comentIA ? `${devolutivaHTML(ss.sim.comentIA)}` : skeletonDoc(3, { titulo: false })}</div>
    </section>` : ""}

    ${
      mats.length > 1
        ? `<section class="card">
            <div class="plano-h"><h2>Aproveitamento por disciplina</h2><span class="cnt">${mats.length}</span><span class="sp"></span></div>
            <div class="sim-por-mat">
              ${mats
                .map((m) => {
                  if (cebraspeAtivo) {
                    const mErros = m.respondidas - m.acertos;
                    const mLiquido = m.acertos - mErros;
                    const mPct = m.total > 0 ? Math.round((mLiquido / m.total) * 100) : 0;
                    const c = mPct >= 70 ? "var(--success)" : mPct >= 50 ? "var(--warn)" : "var(--danger)";
                    const larg = Math.max(0, mPct); // barra não recua abaixo de 0
                    return `<div class="sim-mat-linha">
                      <span class="sim-mat-nome">${esc(m.nome)}</span>
                      <span class="sim-mat-barra"><span class="sim-mat-fill" style="width:${larg}%;background:${c}"></span></span>
                      <span class="sim-mat-num"><b class="num" style="color:${c}">${fmtSinal(mPct)}%</b> · <span class="num">${mLiquido}</span> pts (<span class="num">${m.acertos}−${mErros}</span>)</span>
                    </div>`;
                  }
                  const p = pct(m.acertos, m.total);
                  const c = p >= 70 ? "var(--success)" : p >= 50 ? "var(--warn)" : "var(--danger)";
                  return `<div class="sim-mat-linha">
                      <span class="sim-mat-nome">${esc(m.nome)}</span>
                      <span class="sim-mat-barra"><span class="sim-mat-fill" style="width:${p}%;background:${c}"></span></span>
                      <span class="sim-mat-num"><b class="num" style="color:${c}">${p}%</b> · <span class="num">${m.acertos}/${m.total}</span></span>
                    </div>`;
                })
                .join("")}
            </div>
          </section>`
        : ""
    }

    <div class="plano-h"><h2>Correção</h2><span class="cnt">${r.itens.length}</span><span class="sp"></span></div>
    <div class="lista-questoes">
      ${r.itens
        .map((it, n) => {
          const q = it.q;
          const status = !it.respondida ? `<span class="sim-status nao">não respondida</span>` : it.acertou ? `<span class="sim-status ok">acertou</span>` : `<span class="sim-status erro">errou</span>`;
          return `<div class="card questao">
            <div class="questao-meta">${formato === "ce" ? `<span class="mini-tag">Certo/Errado</span>` : ""}${seloBadge(q.selo, q.fonte)}${q.referencia ? `<span class="questao-ref-chip">${icone("paperclip")} ${esc(q.referencia)}</span>` : ""}</div>
            <div class="questao-enun"><b>${n + 1}.</b> ${esc(q.enunciado)} ${status}</div>
            <div class="questao-alts">${altsCorrecaoHTML(q, formato, it, ss.sim.ordens && ss.sim.ordens[q.id])}</div>
            ${pecaCorrecaoHTML(store, q, it, ss.sim.ordens && ss.sim.ordens[q.id])}
          </div>`;
        })
        .join("")}
    </div>`;

  // Count-up da nota-herói (1ª pintura por sessão; respeita reduced-motion via ativarCountUp).
  if (!notaAnimou) {
    ativarCountUp(root);
    notaAnimou = true;
  }

  ligarPosResposta(root, store);
  bindActions(root, {
    ...acoesPosResposta(store, app, { repintar: () => app.refresh() }),
    novo: () => {
      ss.sim = null;
      salvarSim(formato);
      notaAnimou = false; // próxima prova volta a animar a nota (sem afetar o toggle Cebraspe desta)
      app.refresh();
    },
    "ir-erros": () => {
      ss.sim = null;
      salvarSim(formato);
      app.navigate("erros");
    },
    // Fase 3: fecha o loop no pico de motivação — refaz SÓ as erradas, direto no Modo Foco.
    "refazer-erradas": () => {
      const ids = erradasIds.slice();
      ss.sim = null;
      salvarSim(formato);
      app.navigate(formato === "ce" ? "pratica-ce" : "pratica", { focoErrosIds: ids });
    },
    "toggle-cebraspe": (el) => {
      app.store.setConfig({ correcaoCebraspe: !!(el && el.checked) });
      app.refresh();
    },
  });

  // Fase 3: o Mentor COMENTA o resultado (1x por prova; cacheado em ss.sim.comentIA para
  // sobreviver a re-renders como o toggle Cebraspe). Compara com a média anterior e aponta
  // os tópicos que derrubaram — antes o app ficava mudo no momento de maior emoção.
  if (app.store.iaDisponivel() && ss.sim && !ss.sim.comentIA && !ss.sim._comentando) {
    ss.sim._comentando = true;
    const historico = (st.simulados || []).map((s) => s.aproveitamento).filter((n) => typeof n === "number");
    const anteriores = historico.slice(0, -1); // exclui o registro desta prova (auto-log)
    const mediaAnterior = anteriores.length ? Math.round(anteriores.reduce((a, b) => a + b, 0) / anteriores.length) : null;
    const topErr = {};
    for (const it of r.itens) {
      if (!it.respondida || it.acertou) continue;
      const t = it.q.topicoId ? st.topicos.find((x) => x.id === it.q.topicoId) : null;
      const nome = t ? t.nome : "Sem tópico";
      topErr[nome] = (topErr[nome] || 0) + 1;
    }
    const dados = {
      nota: aproveitamento,
      mediaAnterior,
      totalQuestoes: r.total,
      tempoMin: Math.round(r.tempoSeg / 60),
      porDisciplina: mats.map((m) => ({ nome: m.nome, pct: pct(m.acertos, m.total) })),
      topicosErrados: Object.entries(topErr).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome, n]) => ({ nome, erros: n })),
      // L7 (auditoria F70/F72): as questões erradas, com o que o aluno marcou e o certo, para o comentário dizer
      // QUE conceito foi confundido e o fundamento certo (antes a IA só via nomes de tópicos).
      erradas: r.itens.filter((it) => it.respondida && !it.acertou).slice(0, 15).map((it) => {
        const t = it.q.topicoId ? st.topicos.find((x) => x.id === it.q.topicoId) : null;
        const ce = formato === "ce";
        const rot = (i) => (ce ? (i === 0 ? "Certo" : "Errado") : String((it.q.alternativas || [])[i] || "").slice(0, 300));
        // R2 (L-N3): a justificativa e o porquê da alternativa marcada vão também na múltipla escolha.
        const porque = !ce && Array.isArray(it.q.porques) ? String(it.q.porques[it.escolha] || "").trim() : "";
        return { topico: t ? t.nome : "", enunciado: String(it.q.enunciado || "").slice(0, 700), marcou: rot(it.escolha), correta: rot(it.q.gabarito), ...(it.q.justificativa ? { justificativa: String(it.q.justificativa).slice(0, 400) } : {}), ...(porque ? { porqueDaMarcada: porque.slice(0, 300) } : {}) };
      }),
      emBranco: r.itens.filter((it) => !it.respondida).length,
    };
    comentarSimulado(app.store.get().config, dados)
      .then((txt) => { ss.sim.comentIA = txt; })
      .catch(() => { ss.sim.comentIA = ""; })
      .finally(() => {
        ss.sim._comentando = false;
        const slot = root.querySelector("#sim-mentor-slot");
        if (!slot) return;
        if (ss.sim.comentIA) slot.innerHTML = `${devolutivaHTML(ss.sim.comentIA)}`;
        else slot.closest(".sim-mentor")?.remove(); // falhou: sai de cena em silêncio
      });
  }
}

// Auditoria R2 (V-N1): a devolutiva em blocos (um por parágrafo), com espaço antes de cada título; o md() junta
// tudo com <br> e os títulos colavam no texto de cima, virando um bloco longo no celular.
function devolutivaHTML(txt) {
  return `<div class="sim-devolutiva">${String(txt || "").split(/\n\s*\n|\n(?=\*\*)/).map((b) => b.trim()).filter(Boolean).map((b) => `<div class="sim-dev-bloco">${md(b)}</div>`).join("")}</div>`;
}

// ---------- Consulta posterior (Histórico › Ver correção) ----------
// Reconstrói a correção de um simulado feito no app a partir do snapshot salvo
// (registro.questaoIds + registro.respostas). Read-only, sem cronômetro nem botões.
// Questões apagadas depois do simulado são simplesmente omitidas.
export function correcaoSimuladoHTML(app, registro) {
  const st = app.store.get();
  const formato = registro.formato === "ce" ? "ce" : "mc";
  const ids = Array.isArray(registro.questaoIds) ? registro.questaoIds : [];
  const respostas = registro.respostas || {};
  const itens = ids
    .map((qId) => {
      const q = st.questoes.find((x) => x.id === qId);
      if (!q || (registro.anuladas && registro.anuladas[qId])) return null; // anulada na correção da IA (M3)
      const escolha = respostas[qId];
      const respondida = escolha !== undefined && escolha !== null;
      return { q, escolha, respondida, acertou: respondida && escolha === q.gabarito };
    })
    .filter(Boolean);

  if (!itens.length) {
    return `<div class="sim-corr-vazio">${vazio("Correção indisponível\nAs questões deste simulado foram editadas ou removidas depois que ele foi feito.", "", icone("clipboard-list"))}</div>`;
  }

  const total = itens.length;
  const acertos = itens.filter((it) => it.acertou).length;
  const respondidas = itens.filter((it) => it.respondida).length;
  const aproveitamento = pct(acertos, total);
  const cor = aproveitamento >= 70 ? "var(--success)" : aproveitamento >= 50 ? "var(--warn)" : "var(--danger)";
  const faltaram = total - itens.length; // já filtradas; informa se o registro tinha mais

  // Aproveitamento por matéria (só quando há mais de uma).
  const porMat = new Map();
  for (const it of itens) {
    const k = discKey(st, it.q);
    if (!porMat.has(k)) porMat.set(k, { nome: nomeDisc(st, k), acertos: 0, total: 0 });
    const m = porMat.get(k);
    m.total += 1;
    if (it.acertou) m.acertos += 1;
  }
  const mats = [...porMat.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const matHTML =
    mats.length > 1
      ? `<div class="sim-corr-mats">${mats
          .map((m) => {
            const p = pct(m.acertos, m.total);
            const c = p >= 70 ? "var(--success)" : p >= 50 ? "var(--warn)" : "var(--danger)";
            return `<div class="sim-mat-linha">
                <span class="sim-mat-nome">${esc(m.nome)}</span>
                <span class="sim-mat-barra"><span class="sim-mat-fill" style="width:${p}%;background:${c}"></span></span>
                <span class="sim-mat-num"><b class="num" style="color:${c}">${p}%</b> · <span class="num">${m.acertos}/${m.total}</span></span>
              </div>`;
          })
          .join("")}</div>`
      : "";

  const listaHTML = itens
    .map((it, n) => {
      const q = it.q;
      const status = !it.respondida ? `<span class="sim-status nao">não respondida</span>` : it.acertou ? `<span class="sim-status ok">acertou</span>` : `<span class="sim-status erro">errou</span>`;
      return `<div class="card questao">
          <div class="questao-meta">${formato === "ce" ? `<span class="mini-tag">Certo/Errado</span>` : ""}${seloBadge(q.selo, q.fonte)}${q.referencia ? `<span class="questao-ref-chip">${icone("paperclip")} ${esc(q.referencia)}</span>` : ""}</div>
          <div class="questao-enun"><b>${n + 1}.</b> ${esc(q.enunciado)} ${status}</div>
          <div class="questao-alts">${altsCorrecaoHTML(q, formato, it, null)}</div>
          ${pecaCorrecaoHTML(app.store, q, it, registro.ordens && registro.ordens[q.id])}
        </div>`;
    })
    .join("");

  return `<div class="sim-corr">
      <div class="sim-corr-topo">
        <div class="sim-corr-nota" style="color:${cor}">${aproveitamento}%</div>
        <div class="sim-corr-placar">${plural(acertos, "acerto", "acertos")} · ${plural(respondidas - acertos, "erro", "erros")} · ${total - respondidas} em branco <span class="muted">em ${total}</span></div>
        ${faltaram > 0 ? `<div class="muted small">${faltaram} ${faltaram === 1 ? "questão foi removida" : "questões foram removidas"} depois deste simulado.</div>` : ""}
      </div>
      ${matHTML}
      <div class="sim-corr-lista lista-questoes">${listaHTML}</div>
    </div>`;
}

// ---------- Impressão (ligada ao botão "Imprimir folha" do cabeçalho, em simulados.js) ----------
export function imprimirSimulado(app) {
  const formato = formatoAtivo;
  const ss = SS[formato];
  const st = app.store.get();
  if (ss.sim && ss.sim.resultado) {
    return imprimir("Simulado: correção", printFolha(st, ss.sim.resultado.itens.map((it) => it.q), true, formato));
  }
  const questoes = ss.sim ? ss.sim.questaoIds.map((id) => st.questoes.find((q) => q.id === id)).filter(Boolean) : montarPorCotas(st, formato, ss);
  if (!questoes.length) return toast("Monte o simulado (defina cotas) para imprimir.", "erro");
  return imprimir(ss.sim ? "Simulado: questões" : "Simulado: folha", printFolha(st, questoes, false, formato));
}

function printFolha(st, questoes, comGabarito, formato) {
  if (!questoes.length) return "<p>Nada.</p>";
  return questoes
    .map((q, n) => {
      let corpo;
      if (formato === "ce") {
        corpo = `<div style="margin-top:4px">( ) Certo ( ) Errado${comGabarito ? ` <span class="gab">(gabarito: ${q.gabarito === 0 ? "Certo" : "Errado"})</span>` : ""}</div>`;
      } else {
        corpo = `<div style="margin-top:4px">${q.alternativas.map((a, i) => `${letra(i)} ${esc(a)}${comGabarito && i === q.gabarito ? ' <span class="gab">(gabarito)</span>' : ""}`).join("<br>")}</div>`;
      }
      return `<div class="print-item"><div><b>${n + 1}.</b> ${esc(q.enunciado)}${q.referencia ? ` <span class="print-meta">[${esc(q.referencia)}]</span>` : ""}</div>${corpo}</div>`;
    })
    .join("");
}

// ---------- helpers ----------
function embaralhar(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function letra(i) {
  return String.fromCharCode(65 + i) + ")";
}

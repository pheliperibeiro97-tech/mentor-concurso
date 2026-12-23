// MENTOR (tela nova, v2 dos wireframes aprovada em 08/12/2026; implementada em 09/12/2026).
//
// O início é conciso: «Como você está» (tempo, acerto e revisões, cada número com a amostra que
// o sustenta, mais a tendência com o «Como calculo» recolhido) e a PROPOSTA DA SEMANA com três
// prioridades. A proposta e os ajustes ficam SALVOS desde a análise; nos destinos só entra o que
// for aplicado — pelo aluno, em «Revisar e aplicar…» (sempre pela confirmação, que diz o destino
// de cada grupo), ou pelo nível de autonomia logo após cada análise nova (autoTexto diz o quê); «Ver e ajustar os itens» abre a lista inteira, onde cada item pode
// ser tirado (com «Desfazer»), trocado por outro («Pedir outra», com a IA) e, se for tarefa, mudar
// de dia. Flashcards de uma disciplina vão ao baralho dela; de várias ou de nenhuma, o aluno
// escolhe o baralho antes de aplicar. O chat não fica mais ancorado aqui: abre por «Conversar
// sobre este plano», com a etiqueta que manda a proposta resumida só enquanto estiver ativa.
// A lógica pura está em src/mentor-proposta.js; a gravação, em autonomia.aplicarItensDoPlano.
import { bindActions, toast, avisoIA, seloBadge, imprimir, botaoImprimir, skeletonDoc, plural, md, confirmar, escolher, prenderFoco, fecharAnimado } from "../ui.js";
import { NATUREZAS, USOS } from "../memoria-aluno.js";
import { aplicarItensDoPlano, NIVEIS, TIPOS_PLANO, tiposAutomaticos } from "../autonomia.js";
import { esc, fmtMin, fmtData, humanizarErroIA, todayISO, diaLocal } from "../util.js";
import { icone } from "../icones.js";
import { FASES } from "../ciclo.js";
import { propostaMexida } from "../mentor-proposta.js";
import { GRUPOS, itensDaProposta, itensQueEntram, composicao, prioridades, destinos, diaDaTarefa, comAjuste, proximosDias, resumoParaChat, somarDias, diasEntre, diaLongo, diaCurto, LIMITE_RESUMO_CHAT, conflitosAgenda, qtd, fmtMin as fmtDur } from "../mentor-proposta.js";

let memoriaAtualizadaEm = "";
let memEditando = null; // v0.24: item da memória em edição na linha
// Redesign C13 (PR 7): quais seções recolhidas estão abertas (sobrevive a app.refresh()).
const secoesAbertas = new Set();
let secaoAlvo = null;
// Tela nova: «inicio» ou «ajustar». Volta ao início a cada navegação (não a cada refresh).
let vista = "inicio";
let paramsVistos = null;
let menuAberto = null; // chave ("missoes:0") do item com o ⋯ aberto
let diaAberto = null; // chave da tarefa com a escolha de dia aberta
const trocando = new Set(); // itens esperando a IA («Pedir outra»)
let resultado = null; // o que o último «Aplicar» fez, para dizer na tela (inclusive o que falhou)
let focoDepois = null; // seletor a focar depois do próximo render (teclado não se perde)
let analisando = false;

const dm = (iso) => `${parseInt(String(iso).slice(8, 10), 10)}/${parseInt(String(iso).slice(5, 7), 10)}`;
const ID_ASSUNTO = "proposta-mentor";

export default function renderMentor(root, app) {
  const { store } = app;
  if (app.params !== paramsVistos) {
    paramsVistos = app.params;
    vista = (app.params && app.params.vista) === "ajustar" ? "ajustar" : "inicio";
    menuAberto = null; diaAberto = null;
    // Decisão de 23/12/2026: os atalhos (ex.: Configurações › «Quanto o Mentor faz sozinho») abrem a seção certa.
    if (app.params && app.params.secao) { secaoAlvo = app.params.secao; secoesAbertas.add(secaoAlvo); }
  }
  // Memória do aluno: o que os dados mostram e o que venceu, recalculado 1x por dia de uso.
  const hojeMem = new Date().toISOString().slice(0, 10);
  if (memoriaAtualizadaEm !== hojeMem) { memoriaAtualizadaEm = hojeMem; store.atualizarMemoriaAluno(); }
  const plano = store.get().config.mentorPlano || null;
  if (!plano && vista === "ajustar") vista = "inicio";
  const hoje = todayISO();
  const iaOn = store.iaDisponivel();

  root.innerHTML = `<div class="mentor-layout"><div class="mentor-col mt">${vista === "ajustar" ? ajustarHTML(store, plano, hoje, iaOn) : inicioHTML(store, plano, hoje, iaOn)}</div></div>`;

  // Seções recolhidas: lembra o que está aberto.
  root.querySelectorAll("details.mentor-sec").forEach((d) => d.addEventListener("toggle", () => {
    if (d.open) secoesAbertas.add(d.dataset.sec); else secoesAbertas.delete(d.dataset.sec);
  }));

  // Fase 3: abrir a tela COM plano = plano visto (apaga o selo "plano novo" da barra).
  if (plano && store.marcarPlanoVisto) store.marcarPlanoVisto();

  const salvar = (mudar) => { const atual = store.get().config.mentorPlano; if (atual) store.setMentorPlano(comAjuste(atual, mudar)); };
  const fecharMenus = () => { menuAberto = null; diaAberto = null; };

  bindActions(root, {
    imprimir: () => imprimir("Mentor IA: Mentor Concurso", printMentor(store.snapshotMentor(), store.pontosAtencao(), plano)),
    "adiar-atencao": (el) => {
      store.adiarAtencao(el.getAttribute("data-key"), parseInt(el.getAttribute("data-dias"), 10) || 7);
      toast("Ponto adiado. Volta em 7 dias.");
    },
    "dispensar-atencao": (el) => {
      store.adiarAtencao(el.getAttribute("data-key"), "sempre");
      toast("Ponto dispensado. Reative quando quiser.");
    },
    "reativar-atencao": () => { store.reativarAtencoes(); toast("Pontos de atenção reexibidos."); },
    "reexibir-um": (el) => { store.reativarAtencao(el.getAttribute("data-key")); toast("Ponto reexibido."); },
    "excluir-atencao": (el) => { store.adiarAtencao(el.getAttribute("data-key"), "sempre"); toast("Ponto dispensado de vez."); },
    "ponto-acao": (el) => {
      const params = {};
      if (el.getAttribute("data-disc")) params.focoDisciplinaId = el.getAttribute("data-disc");
      if (el.getAttribute("data-aba")) params.aba = el.getAttribute("data-aba");
      app.navigate(el.getAttribute("data-rota"), params);
    },
    "ir-kpi": (el) => app.navigate(el.getAttribute("data-rota")),
    analisar: async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "A análise do mentor");
      if (analisando) return;
      analisando = true;
      el.disabled = true;
      el.classList.add("is-generating");
      el.textContent = "Analisando…";
      el.setAttribute("aria-label", "Analisando…");
      el.setAttribute("aria-busy", "true");
      toast("O mentor está analisando todo o seu progresso…");
      const slot = document.getElementById("mentor-plano-slot");
      if (slot) slot.innerHTML = `${skeletonDoc(5)}`;
      try {
        await store.analisarComMentor();
        resultado = null;
        const pl = store.get().config.mentorPlano;
        if (pl && pl.autoAplicado) toast(autoTexto(store, pl), "ok");
        if (app.encerrarAssunto) app.encerrarAssunto(ID_ASSUNTO); // a proposta de antes saiu de cena
      } catch (e) {
        toast(humanizarErroIA(e), "erro");
      } finally {
        analisando = false;
        // C14: re-renderiza em vez de esvaziar o slot (uma falha não apaga o último plano salvo).
        app.refresh();
      }
    },
    // ---- Proposta da semana ----
    "mt-revisar": () => { fecharMenus(); abrirConfirmacao(app); },
    "mt-ajustar": () => { vista = "ajustar"; fecharMenus(); app.refresh(); focoDepois = ".mt-volta"; aplicarFoco(root); window.scrollTo?.(0, 0); document.getElementById("content")?.scrollTo?.(0, 0); },
    "mt-voltar": () => { vista = "inicio"; fecharMenus(); app.refresh(); focoDepois = '[data-action="mt-ajustar"]'; aplicarFoco(root); },
    "mt-conversar": () => conversarSobreProposta(app),
    "mt-resultado-ok": () => { resultado = null; app.refresh(); },
    "mt-ver-tarefas": () => { const id = resultado && resultado.missaoId; resultado = null; app.navigate("planejamento", { focoMissaoId: id }); },
    "descartar-plano": async () => {
      if (!(await confirmar("Descartar a proposta desta semana? Nada dela será aplicado; as tarefas ficam registradas como não seguidas no histórico.", { ok: "Descartar" }))) return;
      const atual = store.get().config.mentorPlano;
      registrarTarefasDoPlano(store, atual, () => false, (nome) => { const t = store.acharTopicoPorNome(nome); return t ? t.id : null; });
      store.setMentorPlano(null);
      if (app.encerrarAssunto) app.encerrarAssunto(ID_ASSUNTO);
      vista = "inicio"; fecharMenus();
      app.refresh();
      toast("Proposta descartada.");
    },
    // ---- Ajustar: menu ⋯ de cada item ----
    "mt-menu": (el) => {
      const k = el.getAttribute("data-k");
      diaAberto = null;
      menuAberto = menuAberto === k ? null : k;
      focoDepois = menuAberto ? `.mt-menu [role="menuitem"]:not([disabled])` : `.mt-it[data-k="${k}"] [data-action="mt-menu"]`;
      app.refresh(); aplicarFoco(root);
    },
    "mt-tirar": (el) => {
      const k = el.getAttribute("data-k");
      salvar((a) => { a.fora[k] = true; });
      fecharMenus();
      focoDepois = `.mt-it[data-k="${k}"] [data-action="mt-desfazer"]`;
      app.refresh(); aplicarFoco(root);
      toast("Item tirado da proposta. Use Desfazer para devolvê-lo.");
    },
    "mt-desfazer": (el) => {
      const k = el.getAttribute("data-k");
      salvar((a) => { delete a.fora[k]; delete a.porque[k]; });
      focoDepois = `.mt-it[data-k="${k}"] [data-action="mt-menu"]`;
      app.refresh(); aplicarFoco(root);
    },
    "mt-dia": (el) => {
      const k = el.getAttribute("data-k");
      menuAberto = null; diaAberto = k;
      focoDepois = `.mt-dias [aria-checked="true"]`;
      app.refresh(); aplicarFoco(root);
    },
    "mt-dia-set": (el) => {
      const k = el.getAttribute("data-k");
      const d = el.getAttribute("data-dia") || "";
      salvar((a) => { a.dias[k] = d; });
      diaAberto = null;
      focoDepois = `.mt-it[data-k="${k}"] [data-action="mt-menu"]`;
      app.refresh(); aplicarFoco(root);
      toast(d ? `Tarefa movida para ${diaLongo(d)}, ${dm(d)}.` : "Tarefa sem dia: entra como avulsa no Planejamento.");
    },
    "mt-dia-fechar": (el) => {
      const k = el.getAttribute("data-k");
      diaAberto = null;
      focoDepois = `.mt-it[data-k="${k}"] [data-action="mt-menu"]`;
      app.refresh(); aplicarFoco(root);
    },
    "mt-trocar": async (el) => {
      const k = el.getAttribute("data-k");
      const [tipo, i] = [k.split(":")[0], parseInt(k.split(":")[1], 10)];
      if (!store.iaDisponivel()) return avisoIA(app, "Pedir outra opção");
      fecharMenus();
      trocando.add(k);
      app.refresh();
      try {
        await store.trocarItemDoMentor(tipo, i);
        toast("Trocado. Confira o item novo.", "ok");
      } catch (e) {
        toast(humanizarErroIA(e), "erro");
      } finally {
        trocando.delete(k);
        focoDepois = `.mt-it[data-k="${k}"] [data-action="mt-menu"]`;
        if (app.rotaAtual === "mentor" || document.querySelector(".mt")) { app.refresh(); aplicarFoco(root); }
      }
    },
    // ---- Autonomia (Onda 5) ----
    "aut-nivel": (el) => { store.setConfig({ mentorAutonomia: el.dataset.nivel }); toast(`Autonomia: ${NIVEIS[el.dataset.nivel].nome}.`, "ok"); app.refresh(); },
    "aut-tipo": (el) => {
      const atual = new Set(store.get().config.mentorAutoTipos || ["missoes"]);
      if (el.checked) atual.add(el.dataset.tipo); else atual.delete(el.dataset.tipo);
      store.setConfig({ mentorAutoTipos: [...atual] });
    },
    "aut-checkin": (el) => {
      store.setConfig({ mentorCheckinDesligado: !el.checked });
      toast(el.checked ? "Check-in no Hoje ligado." : "Check-in no Hoje desligado.", "ok");
      // bindActions cancela o clique (preventDefault): o redesenho mostra o estado gravado.
      app.refresh();
    },
    "aut-desfazer": (el) => {
      const n = store.desfazerAcaoAutomatica(el.dataset.id);
      toast(n ? "Desfeito: o que o Mentor aplicou foi removido." : "Nada a desfazer.", n ? "ok" : "erro");
      app.refresh();
    },
    // ---- Memória do aluno (Onda 5) ----
    "mem-add": () => {
      const texto = (root.querySelector("#mem-texto")?.value || "").trim();
      const natureza = root.querySelector("#mem-natureza")?.value === "temporario" ? "temporario" : "declarado";
      const validoAte = root.querySelector("#mem-ate input")?.value || null;
      try {
        store.addMemoria({ texto, natureza, validoAte });
        toast("Guardado. O Mentor passa a considerar isso.", "ok");
      } catch (e) { return toast(e.message, "erro"); }
      app.refresh();
    },
    "mem-confirmar": (el) => { store.confirmarMemoria(el.dataset.id, true); toast("Confirmado: agora é um fato para o Mentor.", "ok"); app.refresh(); },
    "mem-rejeitar": (el) => { store.confirmarMemoria(el.dataset.id, false); toast("Certo: o Mentor não vai mais supor isso.", "ok"); app.refresh(); },
    // v0.24 (M4): corrigir abre a edição NA LINHA: texto, «vale sempre / só por um tempo» e data.
    "mem-corrigir": (el) => { memEditando = el.dataset.id; app.refresh(); },
    "mem-cancelar": () => { memEditando = null; app.refresh(); },
    "mem-salvar": (el) => {
      const li = el.closest(".mem-item");
      const texto = li.querySelector(".mem-ed-txt").value;
      const nat = li.querySelector(".mem-ed-nat")?.value;
      const ate = li.querySelector(".mem-ed-ate input")?.value || null;
      if (nat === "temporario" && !ate) return toast("Diga até quando isso vale.", "erro");
      if (!store.editarMemoria(el.dataset.id, { texto, natureza: nat, validoAte: nat === "temporario" ? ate : undefined })) return toast("Escreva algo para guardar.", "erro");
      memEditando = null;
      toast("Corrigido.", "ok");
      app.refresh();
    },
    "mem-apagar": async (el) => {
      if (!(await confirmar("Apagar isto do que o Mentor sabe de você? Ele deixa de considerar e, se veio dos seus dados, não volta a sugerir."))) return;
      store.apagarMemoria(el.dataset.id);
      app.refresh();
    },
  });

  root.querySelectorAll(".mem-ed-nat").forEach((sel) => sel.addEventListener("change", () => {
    const l = sel.closest(".mem-item").querySelector(".mem-ed-ate");
    if (l) l.hidden = sel.value !== "temporario";
  }));
  // Memória: a data só aparece para "Só por um tempo".
  root.querySelector("#mem-natureza")?.addEventListener("change", (e) => {
    const d = root.querySelector("#mem-ate");
    if (d) d.style.display = e.target.value === "temporario" ? "" : "none";
  });

  // Menu ⋯ e escolha de dia: fecham com Esc (o foco volta ao ⋯) ou com um toque fora deles.
  const aberto = menuAberto || diaAberto;
  const onKey = (e) => {
    if (e.key !== "Escape" || !(menuAberto || diaAberto)) return;
    if (document.querySelector(".modal-overlay")) return;
    const k = menuAberto || diaAberto;
    e.stopPropagation();
    fecharMenus();
    focoDepois = `.mt-it[data-k="${k}"] [data-action="mt-menu"]`;
    app.refresh(); aplicarFoco(root);
  };
  const onFora = (e) => {
    if (!(menuAberto || diaAberto)) return;
    if (e.target.closest(".mt-menu, .mt-dias, [data-action='mt-menu']")) return;
    fecharMenus();
    app.refresh();
  };
  if (menuAberto) requestAnimationFrame(() => { // depois de a rolagem ser devolvida e antes do foco
    const m = root.querySelector(".mt-menu"), b = root.querySelector(".mt-barra");
    if (m && b && m.getBoundingClientRect().bottom > b.getBoundingClientRect().top) m.classList.add("acima");
  });
  if (aberto) {
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onFora, true);
  }
  aplicarFoco(root);

  if (secaoAlvo) {
    // Depois do «volta ao topo» da navegação e de algum redesenho logo em seguida: procura a seção na hora.
    const alvoSec = secaoAlvo; secaoAlvo = null;
    setTimeout(() => {
      const sec = document.querySelector(`#content details.mentor-sec[data-sec="${alvoSec}"]`) || document.querySelector(`details.mentor-sec[data-sec="${alvoSec}"]`);
      if (!sec) return;
      sec.open = true;
      sec.scrollIntoView({ block: "start" });
      sec.querySelector("summary")?.focus({ preventScroll: true });
    }, 200);
  }

  // Auto-disparo da reanálise quando se chega aqui pelo "Refazer meu plano" (Hoje).
  if (app.params && app.params.autoAnalisar) {
    app.params.autoAnalisar = null;
    if (store.iaDisponivel()) root.querySelector('[data-action="analisar"]')?.click();
    else avisoIA(app, "A análise do mentor");
  }

  return () => {
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("pointerdown", onFora, true);
  };
}

function aplicarFoco(root) {
  if (!focoDepois) return;
  const sel = focoDepois;
  focoDepois = null;
  requestAnimationFrame(() => { const el = document.querySelector(sel) || root.querySelector(sel); if (el) el.focus({ preventScroll: false }); });
}

// ---------- início ----------
function inicioHTML(store, plano, hoje, iaOn) {
  const cfg = store.get().config;
  const ult = cfg.mentorUltimaAnalise ? diaLocal(cfg.mentorUltimaAnalise) : null;
  const aplicada = !plano ? propostaAplicada(cfg) : null;
  let sub;
  if (plano && ult) {
    const auto = iaOn && cfg.mentorAutoSemanal !== false;
    // Frente 72: a análise passou a ser diária (na primeira entrada do dia); era «a próxima sai na domingo».
    // Com ajustes do aluno, a análise diária não troca a proposta (auditoria G1): o subtítulo diz isso.
    sub = `Proposta de ${diaLongo(ult)}, ${dm(ult)}${auto ? (propostaMexida(plano) ? "\u00a0· com os seus ajustes: só reanaliso quando você pedir" : ult < hoje ? "\u00a0· atualizo sozinho hoje" : "\u00a0· atualizo sozinho amanhã, quando você entrar") : ""}`;
  } else if (aplicada && iaOn) {
    // Auditoria F70–F72 (V3): depois de aplicar, a tela dizia «Ainda sem proposta» com dois botões de análise.
    const dAp = diaLocal(aplicada);
    const auto = cfg.mentorAutoSemanal !== false;
    sub = `Proposta aplicada ${dAp === hoje ? "hoje" : `em ${diaLongo(dAp)}, ${dm(dAp)}`}${auto ? (dAp === hoje ? "\u00a0· a próxima sai amanhã, quando você entrar" : "\u00a0· preparo a próxima hoje") : ""}`;
  } else sub = iaOn ? "Ainda sem proposta para esta semana" : "Mentor IA desligado";
  const pontos = store.pontosAtencao();
  const ocultas = store.atencaoOcultas();
  const recs = store.recomendacoesComEficacia ? store.recomendacoesComEficacia() : [];
  const memVig = store.memoriaAluno().filter((i) => i.status === "vigente");
  const memPend = memVig.filter((i) => i.natureza === "inferencia" && !i.confirmado).length;
  const nivelAut = (NIVEIS[cfg.mentorAutonomia || "assistido"] || {}).nome || "";
  const secao = (id, titulo, resumo, corpo) => corpo ? `<details class="mentor-sec" data-sec="${id}"${secoesAbertas.has(id) ? " open" : ""}>
      <summary><span class="mentor-sec-chev" aria-hidden="true">${icone("chevron-right")}</span><span class="mentor-sec-tit">${titulo}</span>${resumo ? `<span class="mentor-sec-res">${resumo}</span>` : ""}</summary>
      <div class="mentor-sec-corpo">${corpo}</div>
    </details>` : "";
  return `
    <div class="page-head mentor-head">
      <div>
        <h1>Mentor</h1>
        <p class="sub mt-sub">${esc(sub)}</p>
      </div>
      <div class="mentor-head-acoes">
        ${iaOn && !plano && !aplicada ? "" : iaOn
          ? `<button class="btn" data-action="analisar" aria-label="${plano || aplicada ? "Reanalisar" : "Analisar meu progresso"}" data-tip="${esc(dicaAnalisar(store))}">${plano || aplicada ? `${icone("refresh-cw")} <span class="rot-l">Reanalisar</span>` : `${icone("sparkles")} <span class="rot-l">Analisar meu progresso</span>`}</button>`
          : `<button class="btn" data-action="ir-kpi" data-rota="config" aria-label="Conectar uma IA">${icone("settings")} <span class="rot-l">Conectar uma IA</span></button>`}
        ${botaoImprimir()}
      </div>
    </div>
    ${iaOn ? "" : `<div class="mentor-sem-ia" role="status"><span class="msi-ico">${icone("plug")}</span><span class="msi-txt"><b>Sem IA conectada.</b> A análise nova precisa de uma IA; o Gemini tem chave gratuita.${plano ? " A última proposta salva continua abaixo." : ""}</span><button class="lnk msi-acao" data-action="ir-kpi" data-rota="config">Conectar →</button></div>`}
    ${resultadoHTML()}
    <div class="mt-corpo">
    <section class="mt-estado" aria-labelledby="mt-estado-t">${comoEstaHTML(store, hoje)}</section>
    <div class="mt-principal">
    <section class="card mt-prop" id="mentor-plano-slot" aria-labelledby="mt-prop-t">${propostaHTML(store, plano, hoje, iaOn)}</section>
    ${plano && (plano.analise || (plano.atencao || []).length || (plano.melhorar || []).length) ? `<details class="mt-leve"><summary>${icone("chevron-right")} Ler a análise completa${cortesDe(plano).length ? ` <span class="mt-leve-n">· ${plural(cortesDe(plano).length, "trecho corrigido", "trechos corrigidos")} pelo app</span>` : ""}</summary>
      <div class="mt-leve-corpo">
        ${conferenciaHTML(plano)}
        ${plano.analise ? `<div class="mentor-analise"><div class="mentor-analise-h">${seloBadge("amarelo")}</div><div class="mentor-analise-txt">${md(plano.analise)}</div></div>` : ""}
        ${(plano.atencao || []).length ? `<p class="mt-leve-t">Atenção</p><ul>${plano.atencao.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${(plano.melhorar || []).length ? `<p class="mt-leve-t">Melhorar</p><ul>${plano.melhorar.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      </div></details>` : ""}
    <div class="mentor-secoes">
      ${secao("panorama", "Panorama", `${plural(pontos.length, "ponto de atenção", "pontos de atenção")}`, panoramaHTML(store.snapshotMentor(), pontos, ocultas))}
      ${secao("memoria", "O que o Mentor sabe de você", memPend ? plural(memPend, "hipótese para confirmar", "hipóteses para confirmar") : memVig.length ? plural(memVig.length, "item", "itens") : "", memoriaHTML(store))}
      ${secao("historico", "Histórico de propostas", recs.length ? `${recs.length} · você seguiu ${recs.filter((r) => r.decisao === "seguida").length}` : "", recomendacoesHTML(store))}
      ${secao("autonomia", "Quanto o Mentor faz sozinho", esc(nivelAut), autonomiaHTML(store))}
    </div>
    </div>
    </div>`;
}

function resultadoHTML() {
  if (!resultado) return "";
  const r = resultado;
  return `<div class="mt-resultado${r.falhas.length ? " com-falha" : ""}" role="status">
    <span class="mt-resultado-ico" aria-hidden="true">${icone(r.falhas.length ? "triangle-alert" : "circle-check")}</span>
    <div class="mt-resultado-tx">
      <p><b>${r.n ? `${plural(r.n, "item aplicado", "itens aplicados")}.` : "Nada foi aplicado."}</b>${r.partes.length ? ` ${esc(r.partes.join(" · "))}.` : ""}${r.dias && r.dias.length ? ` Tarefas para ${esc(r.dias.map((d) => `${diaCurto(d)} ${dm(d)}`).join(", "))}.` : ""}</p>
      ${r.missaoId ? `<p><button class="lnk" data-action="mt-ver-tarefas">Ver as tarefas no Planejamento</button></p>` : ""}
      ${r.falhas.length ? `<p>${r.falhas.length === 1 ? "Não entrou" : `Não entraram ${r.falhas.length}`}: ${r.falhas.map((f) => `“${esc(f.titulo)}” (${esc(f.motivo)})`).join("; ")}.</p>` : ""}
    </div>
    <button class="lnk" data-action="mt-resultado-ok">Ok</button>
  </div>`;
}

// «Como você está»: três números com a amostra e a tendência, sem cartão dentro de cartão.
function comoEstaHTML(store, hoje) {
  const ind = store.indicadoresMentor();
  const s = ind.semana, a = ind.acerto, r = ind.revisoes, t = ind.tendencia;
  const desde = (iso) => { const d = diasEntre(iso, hoje); return d === 1 ? "ontem" : d <= 6 ? diaLongo(iso) : dm(iso); };
  const cel = (rot, val, apoio, lnk, rota, dica) => `<div><span class="mt-ind-r">${rot}</span><span class="mt-ind-v">${val}</span><span class="mt-ind-a">${apoio}</span><button class="lnk" data-action="ir-kpi" data-rota="${rota}"${dica ? ` data-tip="${esc(dica)}"` : ""}>${lnk}</button></div>`;
  let tend;
  if (t.tipo === "queda" || t.tipo === "alta") {
    tend = `<span class="mt-tend-ico mt-${t.tipo}" aria-hidden="true">${icone(t.tipo === "queda" ? "trending-down" : "trending-up")}</span><div class="mt-tend-tx"><span class="mt-tend-t">${esc(t.nome)} ${t.tipo === "queda" ? "caiu" : "subiu"} de ${t.de}% para ${t.para}%</span><small>${t.para}% em ${t.nAtual} questões (${t.periodos.atual}) · ${t.de}% em ${t.nAnt} (${t.periodos.anterior})</small>`;
  } else if (t.tipo === "estavel") {
    tend = `<span class="mt-tend-ico" aria-hidden="true">${icone("minus")}</span><div class="mt-tend-tx"><span class="mt-tend-t">Sem mudança de 10 pontos ou mais</span><small>${t.nAtualTotal} questões nesta quinzena, ${t.nAntTotal} na anterior</small>`;
  } else {
    tend = `<span class="mt-tend-ico" aria-hidden="true">${icone("info")}</span><div class="mt-tend-tx"><span class="mt-tend-t">Sem tendência ainda</span><small>${plural(t.nAtualTotal, "questão", "questões")} nesta quinzena, ${t.nAntTotal} na anterior: ${t.nAtualTotal >= 10 && t.nAntTotal >= 10 ? "poucas por disciplina" : "poucas"} para comparar</small>`;
  }
  return `
    <h2 class="mt-sec-t" id="mt-estado-t">Como você está</h2>
    <div class="mt-ind">
      ${cel("Tempo na semana", s.metaMin ? `${fmtMin(s.feitoMin)} de ${fmtMin(s.metaMin)}` : fmtMin(s.feitoMin), `${s.pct !== null ? `${s.pct}% da meta` : "sem meta semanal"} · ${s.dia}º dia de 7`, "Acompanhamento", "diagnostico")}
      ${a.medido
        ? cel("Acerto (últimos 30 dias)", `${a.pct}%`, `em ${a.n} questões`, "Ver por disciplina", "diagnostico")
        : cel("Acerto (últimos 30 dias)", "Ainda sem medida", `${a.n} de 30 questões para medir`, "Fazer questões", "pratica")}
      ${cel("Revisões vencidas", String(r.n), r.n ? `a mais antiga desde ${desde(r.maisAntiga)}` : "nenhuma atrasada", r.n ? "Revisar agora" : "Central de revisões", "revisoes")}
    </div>
    <div class="mt-tend">${tend}
      <details class="mt-como"><summary>Como calculo</summary><p>Comparo as duas últimas quinzenas (${t.periodos.atual} e ${t.periodos.anterior}), disciplina por disciplina, com as questões feitas no app e as registradas nas sessões. Só mostro tendência com 10 questões ou mais em cada quinzena e diferença de 10 pontos ou mais. O acerto geral só aparece com 30 questões ou mais nos últimos 30 dias.</p></details>
    </div></div>`;
}

function propostaHTML(store, plano, hoje, iaOn) {
  const aplicada = !plano && iaOn ? propostaAplicada(store.get().config) : null;
  if (aplicada) {
    const n = store.get().config.mentorAplicadaN || 0;
    const auto = store.get().config.mentorAutoSemanal !== false;
    return `<div class="mt-prop-cab"><h2 class="mt-sec-t" id="mt-prop-t">Proposta para esta semana</h2><span class="muted small">aplicada</span></div>
      <p class="mt-cont">${n ? `${esc(plural(n, "item entrou", "itens entraram"))} no Planejamento e nas telas de cada um.` : "A proposta foi aplicada."} ${auto ? (diaLocal(aplicada) === hoje ? "Amanhã, quando você entrar, eu releio o seu progresso e preparo a próxima." : "Hoje eu releio o seu progresso e preparo a próxima.") : "Para uma proposta nova, use Reanalisar, no topo."}</p>
      ${resultado ? "" : `<div class="mt-acoes"><button class="lnk" data-action="ir-kpi" data-rota="planejamento">Ver no Planejamento →</button></div>`}`;
  }
  if (!plano) {
    return `<div class="mt-prop-cab"><h2 class="mt-sec-t" id="mt-prop-t">Proposta para esta semana</h2></div>
      <p class="mt-cont">${iaOn ? "Ainda sem proposta. O Mentor lê o seu progresso e propõe tarefas, flashcards, questões e leituras para a semana; você revisa cada item antes de aplicar." : "Para a proposta da semana, conecte uma IA. O Gemini tem chave gratuita."}</p>
      <div class="mt-acoes">${iaOn ? `<button class="btn btn-primary" data-action="analisar" data-tip="${esc(dicaAnalisar(store))}">${icone("sparkles")} Analisar meu progresso</button>` : `<button class="btn btn-primary" data-action="ir-kpi" data-rota="config">Conectar uma IA</button>`}</div>`;
  }
  const todos = itensDaProposta(plano, hoje);
  const entram = todos.filter((x) => !x.fora);
  const pri = prioridades(plano);
  return `<div class="mt-prop-cab"><h2 class="mt-sec-t" id="mt-prop-t">Proposta para esta semana</h2><span class="muted small">${entram.length === todos.length ? plural(todos.length, "item", "itens") : `${entram.length} de ${todos.length} itens`}</span></div>
    <p class="mt-cont">${entram.length ? esc(composicao(entram).replace(/(\d+) /g, "$1\u00a0")) : todos.length ? "Você tirou todos os itens. Devolva algum em Ver e ajustar os itens." : "O Mentor não propôs ações desta vez."}</p>
    ${pri.length ? `<ol class="mt-pri">${pri.map((p) => `<li><b>${esc(p.titulo)}</b>${p.motivo ? `<span>${esc(p.motivo)}</span>` : ""}</li>`).join("")}</ol>` : ""}
    ${avisosPropostaHTML(store, plano, todos)}
    <div class="mt-acoes">
      ${entram.length ? `<button class="btn btn-primary" data-action="mt-revisar">Revisar e aplicar…</button>` : ""}
      ${todos.length ? `<button class="btn btn-ghost" data-action="mt-ajustar">Ver e ajustar os itens</button>` : `<button class="btn btn-ghost" data-action="descartar-plano">Fechar a proposta</button>`}
      <button class="btn btn-ghost mt-conversar" data-action="mt-conversar">${icone("message-square")} Conversar sobre este plano</button>
    </div>`;
}

// ---------- ajustar ----------
// Divide os grupos em duas colunas de altura parecida SEM mudar a ordem (a do teclado e a do celular,
// onde as colunas ficam uma embaixo da outra). O título do grupo conta como um item.
function emDuasColunas(grupos) {
  if (grupos.length < 2) return [grupos];
  const peso = (l) => l.reduce((n, [, itens]) => n + itens.length + 1, 0);
  let corte = 1, menor = Infinity;
  for (let i = 1; i < grupos.length; i++) {
    const dif = Math.abs(peso(grupos.slice(0, i)) - peso(grupos.slice(i)));
    if (dif < menor) { menor = dif; corte = i; }
  }
  return [grupos.slice(0, corte), grupos.slice(corte)];
}
function ajustarHTML(store, plano, hoje, iaOn) {
  const todos = itensDaProposta(plano, hoje);
  const entram = todos.filter((x) => !x.fora);
  const grupos = GRUPOS.map((g) => [g, todos.filter((x) => x.tipo === g.tipo)]).filter(([, l]) => l.length);
  const conf = conflitosAgenda(plano, store.agendaMentor(), hoje).porItem;
  const alerta = (x) => {
    const c = conf[x.k];
    if (!c || x.fora) return "";
    const l = [];
    if (c.repete) l.push(`Repete “${esc(c.repete.titulo)}”, já agendada para ${c.repete.rotulo}`);
    if (c.excede) l.push(`Passa do seu tempo do dia: ${c.excede.rotulo} fica com ${fmtDur(c.excede.totalMin)} de ${fmtDur(c.excede.capacidadeMin)}`);
    return `<em class="mt-alerta">${icone("triangle-alert")} ${l.join(" · ")}</em>`;
  };
  const menu = (x) => `<div class="mt-menu" role="menu" aria-label="Ações do item">
      ${x.tipo === "missoes" ? `<button type="button" role="menuitem" data-action="mt-dia" data-k="${x.k}">${icone("calendar")} Mudar o dia</button>` : ""}
      ${x.tipo !== "metas" ? `<button type="button" role="menuitem" data-action="mt-trocar" data-k="${x.k}"${iaOn ? "" : ` disabled title="Precisa de uma IA conectada"`}>${icone("refresh-cw")} Pedir outra${iaOn ? "" : " (precisa de IA)"}</button>` : ""}
      <button type="button" role="menuitem" class="perigo" data-action="mt-tirar" data-k="${x.k}">${icone("x")} Tirar da proposta</button>
    </div>`;
  const dias = (x) => `<div class="mt-dias" role="radiogroup" aria-label="Dia da tarefa “${esc(x.titulo)}”">
      ${[["", "Sem dia"], ...proximosDias(hoje).map((d) => [d, `${d === hoje ? "Hoje" : diaCurto(d)} ${dm(d)}`])].map(([d, rot]) => `<button type="button" role="radio" aria-checked="${(x.dia || "") === d}" data-action="mt-dia-set" data-k="${x.k}" data-dia="${d}">${rot}</button>`).join("")}
      <button type="button" class="lnk mt-dias-x" data-action="mt-dia-fechar" data-k="${x.k}">Fechar</button>
    </div>`;
  const item = (x) => {
    const tit = x.tipo === "missoes" ? `${x.quando} · ${x.titulo}${x.min ? ` · ${x.min} min` : ""}` : x.titulo;
    const esperando = trocando.has(x.k);
    return `<div class="mt-it${x.fora ? " fora" : ""}${esperando ? " trocando" : ""}" data-k="${x.k}">
      <div class="mt-it-tx"><b>${esc(tit)}</b><span>${esperando ? `<span class="orb orb-xs is-thinking" aria-hidden="true"></span> Pedindo outra opção à IA…` : x.fora ? (x.tiradoPeloApp ? `O app tirou: ${esc(x.tiradoPeloApp)}` : "Você tirou este item") : esc(x.motivo)}</span>${alerta(x)}</div>
      ${x.fora
        ? `<button type="button" class="lnk mt-desfazer" data-action="mt-desfazer" data-k="${x.k}" aria-label="Desfazer: devolver “${esc(x.titulo)}” à proposta">Desfazer</button>`
        : `<button type="button" class="mt-it-m${menuAberto === x.k ? " on" : ""}" data-action="mt-menu" data-k="${x.k}" aria-label="Mais opções: ${esc(x.titulo)}" aria-haspopup="menu" aria-expanded="${menuAberto === x.k}"${esperando ? " disabled" : ""}>${icone("ellipsis")}</button>`}
      ${menuAberto === x.k && !x.fora ? menu(x) : ""}
      ${diaAberto === x.k && !x.fora ? dias(x) : ""}
    </div>`;
  };
  return `
    <button class="lnk mt-volta" data-action="mt-voltar">${icone("chevron-left")} Mentor</button>
    <div class="page-head"><div><h1>Ajustar a proposta</h1><p class="sub">${entram.length} de ${plural(todos.length, "item", "itens")} ${entram.length === 1 ? "entra" : "entram"} · os ajustes ficam salvos na proposta; nos destinos, só entra o que você aplicar</p><p class="mt-modo">${esc(autoTexto(store, plano))}</p></div></div>
    <div class="mt-grps">${emDuasColunas(grupos).map((col) => `<div class="mt-grps-c">${col.map(([g, l]) => `<div class="mt-grp"><p class="mt-grp-t">${esc(g.grupo)} <span>${l.filter((x) => !x.fora).length} de ${l.length}</span></p>${l.map(item).join("")}</div>`).join("")}</div>`).join("")}</div>
    <div class="mt-barra">
      <button class="btn btn-primary" data-action="mt-revisar"${entram.length ? "" : " disabled"}>Revisar e aplicar ${plural(entram.length, "item", "itens")}…</button>
      <button class="btn btn-ghost" data-action="mt-voltar">Voltar</button>
      <span class="muted mt-barra-dica">Ações de cada item no ${icone("ellipsis")}</span>
      <button class="lnk lnk-danger mt-barra-desc" data-action="descartar-plano">Descartar a proposta</button>
    </div>`;
}

// ---------- confirmação ----------
// Diz, por destino, o que será criado; com a origem dos flashcards em várias disciplinas (ou
// em nenhuma), pede o baralho e só libera «Aplicar» depois da escolha. Nada é gravado antes.
function abrirConfirmacao(app) {
  const { store } = app;
  const hoje = todayISO();
  const st = () => store.get();
  const discDoTopico = (nome) => { const t = store.acharTopicoPorNome(nome); const d = t ? st().disciplinas.find((x) => x.id === t.disciplinaId) : null; return d ? { id: d.id, nome: d.nome } : null; };
  const ov = document.createElement("div");
  ov.className = "modal-overlay mt-conf";
  let soltar = null;
  const fechar = () => { if (soltar) soltar(); fecharAnimado(ov); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape" && !document.querySelectorAll(".modal-overlay")[1]) { e.stopPropagation(); fechar(); } };
  const pintar = (focar) => {
    const pl = st().config.mentorPlano;
    if (!pl) { fechar(); return; }
    const d = destinos(pl, hoje, discDoTopico, st().disciplinas, store.agendaMentor());
    const linha = (l) => {
      if (l.tipo !== "flashcards") return `<li>${icone(l.ico)}<b>${esc(l.titulo)}</b><em>${esc(l.qtd)}</em>${l.detalhe ? `<small>${esc(l.detalhe)}</small>` : ""}${l.alerta ? `<small class="mt-alerta">${icone("triangle-alert")} ${esc(l.alerta)}. Dá para mudar em <b>Voltar e ajustar</b>.</small>` : ""}</li>`;
      const b = l.baralho;
      if (b.modo === "auto") return `<li>${icone(l.ico)}<b>Flashcards · ${esc(b.disc.nome)}</b><em>${l.qtd}</em><small>baralho da disciplina ${esc(b.origem)}, de onde saem</small></li>`;
      const opc = b.opcoes.map((o) => `<button type="button" role="radio" aria-checked="${!!(b.disc && b.disc.id === o.id)}" class="${b.disc && b.disc.id === o.id ? "on" : ""}" data-baralho="${esc(o.id)}">${esc(o.nome)}</button>`).join("");
      const outraEscolhida = b.disc && !b.opcoes.some((o) => o.id === b.disc.id);
      return `<li>${icone(l.ico)}<b>Flashcards · ${b.disc ? esc(b.disc.nome) : `<span class="mt-falta">escolha o baralho</span>`}</b><em>${l.qtd}</em>
        <small>${b.disc ? `baralho que você escolheu; os ${l.qtd} ${esc(b.motivo)}${b.semTopicoAoEntrar ? `. ${b.semTopicoAoEntrar === 1 ? "O de outra disciplina entra" : `Os ${b.semTopicoAoEntrar} de outra disciplina entram`} sem o tópico` : ""}` : `os ${l.qtd} ${esc(b.motivo)}`}</small>
        <div class="mt-dest" role="radiogroup" aria-label="Baralho dos ${l.qtd} flashcards">${opc}<button type="button" role="radio" aria-checked="${!!outraEscolhida}" class="${outraEscolhida ? "on" : ""}" data-baralho="_outro">${outraEscolhida ? `${esc(b.disc.nome)}…` : "Outro…"}</button></div></li>`;
    };
    const google = st().config.iaProvider === "gemini" ? "ao Google" : "à IA";
    ov.innerHTML = `<div class="modal mt-conf-modal" role="dialog" aria-modal="true" aria-labelledby="mt-conf-t">
      <p class="mt-conf-t" id="mt-conf-t">Aplicar ${plural(d.n, "item", "itens")}?</p>
      <p class="muted small mt-conf-s">Ao tocar em <b>Aplicar</b>, isto entra nos destinos abaixo. Até lá, só a proposta fica salva no app, com os seus ajustes.</p>
      <p class="mt-modo">${esc(autoTexto(store, pl))}</p>
      <ul class="mt-conf-l">${d.linhas.map(linha).join("")}</ul>
      <p class="mt-conf-n">Os flashcards, as questões e os resumos já foram escritos pela IA na análise; aplicar não envia nada ${google}. Cada item entra com o selo de origem. Se algum não puder ser gravado, os outros entram, e o que falhou é dito pelo nome.</p>
      ${d.falta ? `<p class="mt-conf-n mt-falta" id="mt-conf-falta">Escolha o baralho dos flashcards para aplicar.</p>` : ""}
      <div class="modal-acoes"><button class="btn btn-ghost" data-c="ajustar">Voltar e ajustar</button><button class="btn btn-primary" data-c="aplicar"${d.falta ? ` disabled aria-describedby="mt-conf-falta"` : ""}>Aplicar ${plural(d.n, "item", "itens")}</button></div>
    </div>`;
    if (focar) requestAnimationFrame(() => ov.querySelector(focar)?.focus());
  };
  pintar();
  document.body.appendChild(ov);
  soltar = prenderFoco(ov);
  document.addEventListener("keydown", onKey);
  ov.addEventListener("click", async (e) => {
    if (e.target === ov) return fechar();
    const bar = e.target.closest("[data-baralho]");
    if (bar) {
      let id = bar.getAttribute("data-baralho");
      if (id === "_outro") {
        id = await escolher("Em que baralho entram os flashcards?", st().disciplinas.map((x) => ({ value: x.id, label: x.nome })), { lista: true });
        if (!id) return;
      }
      const atual = st().config.mentorPlano;
      if (atual) store.setMentorPlano(comAjuste(atual, (a) => { a.baralho = id; }, { doAluno: false }));
      pintar(`[data-baralho="${CSS.escape(bar.getAttribute("data-baralho"))}"]`);
      return;
    }
    const c = e.target.closest("[data-c]");
    if (!c) return;
    if (c.getAttribute("data-c") === "ajustar") {
      fechar();
      vista = "ajustar"; menuAberto = null; diaAberto = null;
      app.refresh();
      return;
    }
    if (c.disabled) return;
    fechar();
    aplicarProposta(app);
  });
}

const MOTIVO_FALHA = { questoes: "a IA não indicou a alternativa certa", flashcards: "faltou a frente ou o verso", missoes: "não foi possível criar a tarefa", erros: "faltou a descrição", resumos: "faltou o conteúdo", indicacoes: "faltou a referência" };
function aplicarProposta(app) {
  const { store } = app;
  const hoje = todayISO();
  const pl = store.get().config.mentorPlano;
  if (!pl) return;
  const discDoTopico = (nome) => { const t = store.acharTopicoPorNome(nome); const d = t ? store.get().disciplinas.find((x) => x.id === t.disciplinaId) : null; return d ? { id: d.id, nome: d.nome } : null; };
  const d = destinos(pl, hoje, discDoTopico, store.get().disciplinas);
  if (d.falta) return toast("Escolha o baralho dos flashcards antes de aplicar.", "erro");
  const entram = new Set(itensQueEntram(pl, hoje).map((x) => x.k));
  const fc = d.linhas.find((l) => l.tipo === "flashcards");
  const baralho = fc && fc.baralho && fc.baralho.modo === "escolhido" ? fc.baralho.disc.id : null;
  const res = aplicarItensDoPlano(store, pl, (tipo, i) => entram.has(tipo === "metas" ? "metas:0" : `${tipo}:${i}`), { diaDe: (i) => diaDaTarefa(pl, i, hoje), baralho });
  const topId = (nome) => { const t = store.acharTopicoPorNome(nome); return t ? t.id : null; };
  registrarTarefasDoPlano(store, pl, (i) => entram.has(`missoes:${i}`), topId);
  const n = {};
  for (const c of res.criados) n[c.tipo] = (n[c.tipo] || 0) + 1;
  const partes = GRUPOS.filter((g) => n[g.tipo]).map((g) => g.tipo === "metas" ? "metas atualizadas" : `${n[g.tipo]} em ${g.destino}${g.tipo === "flashcards" && fc && fc.baralho && fc.baralho.disc ? ` · ${fc.baralho.disc.nome}` : ""}`);
  // Frente 72: diz em que dias as tarefas entraram e leva até elas (no domingo, a proposta agenda para a semana seguinte,
  // que a grade do Planejamento ainda não mostra).
  const missIds = res.criados.filter((c) => c.tipo === "missoes" && c.id).map((c) => c.id);
  const dias = [...new Set(missIds.map((id) => (store.get().missoes.find((m) => m.id === id) || {}).data).filter(Boolean))].sort();
  resultado = { n: res.n, partes, missaoId: missIds[0] || null, dias, falhas: res.falhas.map((f) => ({ ...f, motivo: MOTIVO_FALHA[f.tipo] || "não foi possível gravar" })) };
  store.setConfig({ mentorAplicadaEm: new Date().toISOString(), mentorAplicadaN: res.n });
  store.setMentorPlano(null);
  if (app.encerrarAssunto) app.encerrarAssunto(ID_ASSUNTO);
  vista = "inicio"; menuAberto = null; diaAberto = null;
  app.refresh();
  // A faixa do resultado, no topo, já diz o que entrou (V3: o toast repetia). Só leva a página até ela.
  requestAnimationFrame(() => { const f = document.querySelector(".mt-resultado"); if (f) f.scrollIntoView({ block: "nearest" }); });
}

// A proposta foi aplicada depois da última análise (e não há outra). Devolve a data da aplicação ou null.
function propostaAplicada(cfg) {
  const ap = cfg.mentorAplicadaEm;
  if (!ap) return null;
  if (cfg.mentorUltimaAnalise && cfg.mentorUltimaAnalise > ap) return null;
  return ap;
}

// ---------- chat contextual ----------
// Abre o chat com a etiqueta «Conversando sobre: a proposta desta semana». Enquanto ela estiver
// ativa, a proposta resumida (cerca de 600 caracteres) vai junto com cada mensagem; o × a tira.
function conversarSobreProposta(app) {
  const { store } = app;
  if (!app.conversarSobre) { if (app.perguntarNoChat) app.perguntarNoChat(); return; }
  const pl = store.get().config.mentorPlano;
  if (!pl) return;
  const hoje = todayISO();
  const pri = prioridades(pl);
  const n = itensQueEntram(pl, hoje).length;
  const p1 = pri[0] ? pri[0].titulo : "";
  const google = store.get().config.iaProvider === "gemini" ? "ao Google" : "à IA";
  const chip = (q, rot, ico) => `<button class="chat-chip" data-q="${esc(q)}">${icone(ico)}<span>${esc(rot)}</span></button>`;
  app.conversarSobre({
    id: ID_ASSUNTO,
    rotulo: "a proposta desta semana",
    envia: "a proposta resumida",
    resumo: () => resumoParaChat(store.get().config.mentorPlano, todayISO()),
    limite: LIMITE_RESUMO_CHAT,
    saudacao: () => `<div class="chat-boas chat-ctx">
      <p class="chat-ctx-t">Sobre a proposta desta semana</p>
      <p class="chat-ctx-p">Vejo a proposta que está na tela: ${plural(n, "item", "itens")}${p1 ? `, com “${esc(p1)}” em primeiro` : ""}. Posso explicar uma escolha ou sugerir mudanças; para mudar um item, use <b>Ver e ajustar os itens</b>. Nada muda sem o seu ok.</p>
      <p class="chat-ctx-s">Perguntas comuns</p>
      <div class="chat-sugestoes">
        ${p1 ? chip(`Por que “${p1}” vem primeiro na proposta?`, `Por que ${p1} primeiro?`, "message-square") : ""}
        ${chip("Pela proposta desta semana, o que faço primeiro amanhã?", "O que faço primeiro amanhã?", "calendar")}
        ${chip("Dá para cumprir a proposta desta semana com menos tempo? O que cortar primeiro?", "Dá para fazer com menos tempo?", "clock-3")}
      </div>
      <p class="chat-ctx-n">Enquanto a etiqueta estiver ativa, vão ${google} com cada mensagem: a sua pergunta, as últimas mensagens, o panorama do seu estudo e esta proposta resumida (cerca de ${LIMITE_RESUMO_CHAT} caracteres). Tire a etiqueta no × para parar de enviar a proposta.</p>
    </div>`,
  });
}

// ---------- Autonomia do Mentor (Onda 5) ----------
function autonomiaHTML(store) {
  const cfg = store.get().config;
  const nivel = cfg.mentorAutonomia || "assistido";
  const tipos = new Set(cfg.mentorAutoTipos || ["missoes"]);
  const hist = store.acoesAutomaticas().slice(0, 8);
  const data = (iso) => fmtData(String(iso || ""));
  return `<section class="card mentor-autonomia">
    <div class="plano-h"><h2 class="mentor-sec-t">${icone("sliders-horizontal")} Quanto o Mentor faz sozinho</h2></div>
    <div class="aut-niveis" role="radiogroup" aria-label="Nível de autonomia">
      ${Object.entries(NIVEIS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === nivel}" class="aut-nivel${k === nivel ? " on" : ""}" data-action="aut-nivel" data-nivel="${k}"><b>${esc(v.nome)}</b><span class="small muted">${esc(v.desc)}</span></button>`).join("")}
    </div>
    ${nivel === "autonomo" ? `<div class="aut-tipos small"><span class="muted">Pode aplicar sozinho:</span> ${Object.entries(TIPOS_PLANO).map(([k, v]) => `<label class="inline"><input type="checkbox" data-action="aut-tipo" data-tipo="${k}" ${tipos.has(k) ? "checked" : ""}/> ${esc(v)}</label>`).join(" ")}</div>` : ""}
    <label class="inline small aut-checkin"><input type="checkbox" data-action="aut-checkin" ${cfg.mentorCheckinDesligado ? "" : "checked"}/> Check-in no Hoje: uma faixa discreta por dia, com uma sugestão e <b>Dispensar</b></label>
    ${hist.length ? `<div class="aut-hist u-mt-8"><div class="small"><b>O que o Mentor aplicou sozinho</b></div><ul class="mem-lista">${hist.map((h) => `<li class="mem-item"><span class="small">${data(h.em)} · ${h.criados.length} ${h.criados.length === 1 ? "item" : "itens"} (${[...new Set(h.criados.map((c) => TIPOS_PLANO[c.tipo]))].map(esc).join(", ")})${h.resumo ? ` · <span class="muted">${esc(h.resumo)}</span>` : ""}</span>
        <span class="small">${h.desfeitaEm ? `<span class="muted">desfeito em ${data(h.desfeitaEm)}</span>` : `<button type="button" class="lnk" data-action="aut-desfazer" data-id="${esc(h.id)}">desfazer</button>`}</span></li>`).join("")}</ul></div>` : ""}
  </section>`;
}

// ---------- Recomendações: histórico e eficácia (Onda 5) ----------
// As tarefas de um plano viram recomendações (seguidas ou recusadas), com o porquê e o
// acerto do tópico naquele momento. O resultado é dito como INDÍCIO (src/recomendacoes.js).
function registrarTarefasDoPlano(store, p, foiSeguida, topId) {
  const missoes = (p && p.acoes && p.acoes.missoes) || [];
  if (!missoes.length || !store.registrarRecomendacoes) return;
  store.registrarRecomendacoes(missoes.map((m, i) => ({
    titulo: m.titulo,
    topicoId: m.topico ? topId(m.topico) : null,
    justificativa: m.porque || (p.analise ? String(p.analise).slice(0, 200) : null),
    seguida: !!foiSeguida(i),
  })));
}
const ROTULO_EFICACIA = {
  "indicio-melhora": ["trending-up", "indício de que ajudou"],
  "indicio-piora": ["trending-down", "indício de piora"],
  "sem-diferenca": ["minus", "sem diferença clara"],
  "amostra-pequena": ["hourglass", "ainda sem amostra"],
  "sem-topico": ["minus", "sem tópico para medir"],
  "sem-base": ["minus", "sem base anterior"],
};
function recomendacoesHTML(store) {
  const recs = store.recomendacoesComEficacia ? store.recomendacoesComEficacia() : [];
  if (!recs.length) return "";
  const data = (iso) => fmtData(String(iso || ""));
  const seguidas = recs.filter((r) => r.decisao === "seguida").length;
  void seguidas;
  return `<div class="mentor-recs">
      <p class="muted small">Cada tarefa que o Mentor propôs, se você seguiu, e o que aconteceu no tópico depois. É <b>indício</b>, não prova: compara com tópicos de dificuldade parecida no mesmo período e não conclui nada com menos de 10 questões.</p>
      <ul class="mem-lista">${recs.slice(0, 40).map((r) => {
        const [ic, rot] = ROTULO_EFICACIA[r.eficacia.estado] || ["minus", ""];
        return `<li class="mem-item">
          <span class="mem-txt"><b>${esc(r.titulo)}</b> <span class="rec-decisao rec-${r.decisao}">${r.decisao === "seguida" ? "seguida" : "recusada"}</span></span>
          <span class="muted small">${data(r.em)}${r.topicoNome ? ` · ${esc(String(r.topicoNome).slice(0, 80))}` : ""}${r.contexto && r.contexto.acerto !== null && r.contexto.acerto !== undefined ? ` · na época: ${r.contexto.acerto}% em ${r.contexto.questoes} questões` : ""}</span>
          ${r.justificativa ? `<span class="small">Por quê: ${esc(r.justificativa)}</span>` : ""}
          <span class="small rec-efic rec-${r.eficacia.estado}">${icone(ic)} <b>${esc(rot)}.</b> ${esc(r.eficacia.texto)}</span>
        </li>`;
      }).join("")}</ul>
  </div>`;
}

// ---------- "O que o Mentor sabe de você" (Onda 5) ----------
// Cada item mostra a natureza (você disse / seus dados mostram / o Mentor acha / por um tempo)
// e dá para corrigir e apagar. Hipótese só vira fato com «Confirmar».
function memoriaHTML(store) {
  const itens = store.memoriaAluno();
  const data = (iso) => fmtData(String(iso || ""));
  const acoes = (it) => `${it.natureza !== "observado" ? `<button type="button" class="lnk" data-action="mem-corrigir" data-id="${esc(it.id)}">corrigir</button> · ` : ""}<button type="button" class="lnk" data-action="mem-apagar" data-id="${esc(it.id)}">apagar</button>`;
  const linha = (it) => memEditando === it.id ? `<li class="mem-item mem-editando">
      <input class="input mem-ed-txt" type="text" maxlength="300" value="${esc(it.texto)}" aria-label="Texto" />
      ${it.natureza === "declarado" || it.natureza === "temporario" ? `<div class="mem-ed-linha">
        <select class="input mem-ed-nat" aria-label="Por quanto tempo vale"><option value="declarado"${it.natureza === "declarado" ? " selected" : ""}>Vale sempre</option><option value="temporario"${it.natureza === "temporario" ? " selected" : ""}>Só por um tempo</option></select>
        <label class="small mem-ed-ate"${it.natureza === "temporario" ? "" : " hidden"}>até <input type="date" class="input" value="${esc(it.validoAte || "")}" /></label>
        <span class="sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="mem-cancelar">Cancelar</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="mem-salvar" data-id="${esc(it.id)}">Salvar</button>
      </div>` : `<div class="mem-ed-linha"><span class="sp"></span><button type="button" class="btn btn-ghost btn-sm" data-action="mem-cancelar">Cancelar</button><button type="button" class="btn btn-primary btn-sm" data-action="mem-salvar" data-id="${esc(it.id)}">Salvar</button></div>`}
    </li>` : `<li class="mem-item">
      <span class="mem-txt">${esc(it.texto)}</span>
      <span class="muted small mem-meta">${it.natureza === "temporario" && it.validoAte ? `até ${data(it.validoAte)} · ` : ""}${it.natureza === "observado" ? `atualizado em ${data(it.atualizadoEm)}` : `desde ${data(it.criadoEm)}`}${it.status === "desatualizado" && it.motivo ? ` · <b>desatualizado:</b> ${esc(it.motivo)}` : ""} · ${acoes(it)}</span>
    </li>`;
  const vigentes = itens.filter((i) => i.status === "vigente");
  const pendentes = vigentes.filter((i) => i.natureza === "inferencia" && !i.confirmado);
  const grupoDe = (nat) => vigentes.filter((i) => i.natureza === nat && !(nat === "inferencia" && !i.confirmado));
  const antigos = itens.filter((i) => i.status === "desatualizado");
  const grupos = ["declarado", "observado", "inferencia", "temporario"]
    .map((nat) => [nat, grupoDe(nat)])
    .filter(([, l]) => l.length)
    .map(([nat, l]) => `<div class="mem-grupo"><div class="mem-grupo-t">${icone(NATUREZAS[nat].icone)} ${esc(nat === "inferencia" ? "O Mentor deduziu e você confirmou" : NATUREZAS[nat].nome)}</div><ul class="mem-lista">${l.map(linha).join("")}</ul></div>`)
    .join("");
  return `<section class="card mentor-memoria" data-mem>
    <div class="plano-h"><h2 class="mentor-sec-t">${icone("brain")} O que o Mentor sabe de você</h2><span class="muted small mentor-sec-sub">usado em: ${USOS.join(", ")}</span></div>
    ${pendentes.length ? `<div class="mem-pendentes">${pendentes.map((it) => `<div class="mem-pendente">${icone("sparkles")} <span><b>O Mentor acha:</b> ${esc(it.texto)}</span>
        <span class="mem-pendente-acoes"><button type="button" class="btn btn-soft btn-sm" data-action="mem-confirmar" data-id="${esc(it.id)}">Confirmar</button><button type="button" class="btn btn-ghost btn-sm" data-action="mem-rejeitar" data-id="${esc(it.id)}">Não é bem assim</button></span></div>`).join("")}
      <p class="muted small u-m-0">Enquanto você não confirma, o Mentor trata isso como hipótese, nunca como fato.</p></div>` : ""}
    ${grupos || `<p class="muted small">O Mentor ainda não sabe nada sobre você além dos números. Conte abaixo o que ajuda a montar o seu estudo (rotina, horários, trabalho, uma semana diferente).</p>`}
    ${antigos.length ? `<details class="mem-antigos"><summary class="muted small">Desatualizados (${antigos.length}): não vão mais para o Mentor</summary><ul class="mem-lista">${antigos.map(linha).join("")}</ul></details>` : ""}
    <div class="mem-novo u-mt-8">
      <label class="sr-only" for="mem-texto">Conte algo ao Mentor</label>
      <input id="mem-texto" class="input" type="text" maxlength="300" placeholder="Conte algo ao Mentor: “trabalho até as 18 h”, “estudo 2 h por dia”, “viajo esta semana”…" />
      <select id="mem-natureza" class="input mem-natureza" aria-label="Por quanto tempo vale">
        <option value="declarado">Vale sempre</option>
        <option value="temporario">Só por um tempo</option>
      </select>
      <label id="mem-ate" class="small mem-ate" style="display:none">até <input type="date" class="input" /></label>
      <button type="button" class="btn btn-primary" data-action="mem-add">Guardar</button>
    </div>
  </section>`;
}

// ---------- panorama offline (sempre disponível, sem IA) ----------
function panoramaHTML(snap, pontos, ocultas) {
  const metas = snap.metas;
  const e = snap.cicloTempoMin;
  const obs = snap.observacoes.slice(0, 4);

  const itens = pontos.length
    ? pontos
        .map(
          (p) => `<li>
            <span class="ponto-ico" aria-hidden="true">${icone(p.icone || "triangle-alert")}</span>
            <span class="ponto-txt">${esc(p.txt)}</span>
            <span class="ponto-acoes">
              <span class="ponto-sec">
                <button class="lnk" data-action="adiar-atencao" data-key="${esc(p.key)}" data-dias="7" data-tip-pos="cima-dir" data-tip="Lembrar de novo daqui a 7 dias.">adiar 7 dias</button>
                <button class="lnk lnk-danger" data-action="dispensar-atencao" data-key="${esc(p.key)}" data-tip-pos="cima-dir" data-tip="Não mostrar mais (você pode reexibir depois).">dispensar</button>
              </span>
              ${p.acao ? `<button class="lnk ponto-cta" data-action="ponto-acao" data-rota="${esc(p.acao.rota)}" data-disc="${esc(p.acao.disc || "")}" data-aba="${esc(p.acao.aba || "")}" data-tip="Ir resolver isso agora.">${esc(p.acao.label)} ${icone("arrow-right")}</button>` : ""}
            </span>
          </li>`
        )
        .join("")
    : `<li>Nada urgente no radar. Siga o ciclo de aprendizado e avance no edital.</li>`;

  return `
    <section class="card mentor-panorama">
      <div class="plano-h"><h2 class="mentor-sec-t"><span class="orb orb-sm" aria-hidden="true"></span> Panorama</h2><span class="muted small mentor-sec-sub">(o que precisa de atenção)</span></div>
      <ul class="mentor-alertas">${itens}</ul>
      ${
        ocultas.length
          ? `<details class="mentor-ocultas">
              <summary>${plural(ocultas.length, "ponto adiado/dispensado", "pontos adiados/dispensados")} · gerenciar</summary>
              <ul class="mentor-ocultas-lista">
                ${ocultas
                  .map(
                    (o) => `<li>
                      <span class="ponto-txt">${esc(o.txt)} <span class="mini-tag">${o.dispensado ? "dispensado" : "adiado"}</span></span>
                      <span class="ponto-acoes">
                        <button class="lnk ponto-cta" data-action="reexibir-um" data-key="${esc(o.key)}" data-tip-pos="cima-dir" data-tip="Voltar a mostrar este ponto agora.">reexibir</button>
                        ${o.dispensado ? "" : `<button class="lnk lnk-danger" data-action="excluir-atencao" data-key="${esc(o.key)}" data-tip-pos="cima-dir" data-tip="Dispensar de vez (não volta sozinho).">excluir</button>`}
                      </span>
                    </li>`
                  )
                  .join("")}
              </ul>
              <button class="lnk" data-action="reativar-atencao">Reexibir todos</button>
            </details>`
          : ""
      }
      <div class="mentor-vitals">
        <button class="mv-tile" data-action="ir-kpi" data-rota="diagnostico" data-tip="Quanto do edital você já cobriu: abre o Acompanhamento.">
          <span class="mv-num">${snap.coberturaEdital.pct}<i>%</i></span><span class="mv-lab">Cobertura do edital</span>
        </button>
        <button class="mv-tile" data-action="ir-kpi" data-rota="diagnostico" data-tip="Seu % de acerto nas questões: abre o Acompanhamento.">
          <span class="mv-num">${snap.aproveitamentoGeral === null ? '<span class="sem-dado">Sem dado</span>' : `${snap.aproveitamentoGeral}<i>%</i>`}</span><span class="mv-lab" data-tip="Acertos sobre todas as questões que você já resolveu, desde o início.">Aproveitamento${snap.totalTentativas ? ` · ${snap.totalTentativas} questões` : ""}</span>
        </button>
        <button class="mv-tile" data-action="ir-kpi" data-rota="diagnostico" data-tip="Tempo estudado nesta semana${metas.semanalMin ? " frente à sua meta" : ""}: abre o Acompanhamento.">
          <span class="mv-num">${fmtMin(metas.feitoSemanaMin)}${metas.semanalMin ? `<i> / ${fmtMin(metas.semanalMin)}</i>` : ""}</span><span class="mv-lab">Semana${metas.semanalMin ? " / meta" : ""}</span>
        </button>
      </div>
      <button class="lnk small mv-link" data-action="ir-kpi" data-rota="diagnostico" data-tip="Ver evolução, tempo, calendário e distribuição por etapa.">ver evolução completa no Acompanhamento ${icone("arrow-right")}</button>
      ${
        obs.length
          ? `<div class="mentor-obs"><b class="muted small">Você anotou recentemente:</b>
              <ul>${obs.map((o) => `<li class="muted small">${esc(o.nota)}${o.topico ? ` <i>(${esc(o.topico)})</i>` : ""}</li>`).join("")}</ul></div>`
          : ""
      }
    </section>`;
}

// ---------- impressão ----------
function printMentor(snap, pontos, p) {
  const e = snap.cicloTempoMin;
  let h = `<h2>Panorama</h2><ul>`;
  if (snap.prova) h += `<li>Prova: ${esc(snap.prova.data)} (faltam ${snap.prova.diasRestantes} dias)</li>`;
  h += `<li>Cobertura do edital: ${snap.coberturaEdital.pct}% (${snap.coberturaEdital.cobertos}/${snap.coberturaEdital.total})</li>`;
  h += `<li>Aproveitamento geral: ${snap.aproveitamentoGeral === null ? "sem dado" : snap.aproveitamentoGeral + "%"}</li>`;
  h += `<li>Tempo por fase: ${esc(FASES.E.nome)} ${fmtMin(e.E)} · ${esc(FASES.A.nome)} ${fmtMin(e.A)} · ${esc(FASES.R.nome)} ${fmtMin(e.R)}</li></ul>`;
  h += `<h2>Pontos de atenção</h2>`;
  h += pontos.length ? `<ul>${pontos.map((x) => `<li>${esc(x.txt)}</li>`).join("")}</ul>` : `<p>Nada urgente.</p>`;
  if (snap.observacoes.length)
    h += `<h2>Anotações das sessões</h2><ul>${snap.observacoes.map((o) => `<li>${esc(o.nota)}${o.topico ? ` (${esc(o.topico)})` : ""}</li>`).join("")}</ul>`;
  if (p) {
    h += `<h2>Análise do mentor</h2><div>${md(p.analise)}</div>`;
    if (p.atencao.length) h += `<h3>Atenção</h3><ul>${p.atencao.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    if (p.melhorar.length) h += `<h3>Melhorar</h3><ul>${p.melhorar.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const a = p.acoes;
    if (a.metas) h += `<h3>Metas sugeridas</h3><p>Diária ${fmtMin(a.metas.diariaMin)} · Semanal ${fmtMin(a.metas.semanalMin)}</p>`;
    if (a.missoes.length) h += `<h3>Tarefas</h3><ul>${a.missoes.map((m) => `<li>${esc(m.titulo)}</li>`).join("")}</ul>`;
    if (a.flashcards.length) h += `<h3>Flashcards</h3><ul>${a.flashcards.map((c) => `<li><b>${esc(c.frente)}</b> → ${esc(c.verso)}</li>`).join("")}</ul>`;
    if (a.questoes.length) h += `<h3>Questões</h3><ul>${a.questoes.map((q) => `<li>${esc(q.enunciado)}</li>`).join("")}</ul>`;
    if (a.erros.length) h += `<h3>Caderno de Erros</h3><ul>${a.erros.map((x) => `<li>${esc(x.descricao)}</li>`).join("")}</ul>`;
    if ((a.resumos || []).length) h += `<h3>Resumos</h3><ul>${a.resumos.map((r) => `<li><b>${esc(r.titulo)}</b>: ${esc(r.conteudo)}</li>`).join("")}</ul>`;
    if ((a.indicacoes || []).length) h += `<h3>Lei Seca e Jurisprudência</h3><ul>${a.indicacoes.map((i) => `<li>${esc(i.tipo === "juris" ? "jurisprudência" : "lei seca")}: ${esc(i.referencia)}</li>`).join("")}</ul>`;
  }
  return h;
}

// ---------- o que é salvo, o que a autonomia aplica e o que só entra ao aplicar ----------
// A proposta (e os ajustes do aluno) é SALVA em config.mentorPlano desde a análise; nos destinos
// (Planejamento, Flashcards…) só entra o que for aplicado: pelo aluno, em «Aplicar», ou pelo
// nível de autonomia, logo depois de cada análise nova (plano.autoAplicado diz o que entrou).
const listaNatural = (l) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);
function dicaAnalisar(store) {
  const cfg = store.get().config;
  const nivel = cfg.mentorAutonomia || "assistido";
  if (nivel === "assistido") return "A IA lê o seu progresso e monta a proposta da semana, que fica salva para você revisar. Nos destinos, só entra o que você aplicar.";
  const tipos = [...tiposAutomaticos(cfg)].map((t) => TIPOS_PLANO[t]);
  return `A IA lê o seu progresso e monta a proposta da semana. No modo ${NIVEIS[nivel].nome}, ${listaNatural(tipos)} entram direto nos destinos, menos o que repete a agenda ou passa do tempo do dia; o resto fica salvo para você revisar.`;
}
function autoTexto(store, plano) {
  const cfg = store.get().config;
  const nivel = cfg.mentorAutonomia || "assistido";
  const aa = plano && plano.autoAplicado;
  const reg = aa && aa.regId ? store.acoesAutomaticas().find((r) => r.id === aa.regId) : null;
  const entrou = aa ? Object.entries(aa.porTipo || {}).filter(([, n]) => n > 0) : [];
  const retidos = aa && aa.retidos ? ` ${aa.retidos === 1 ? "1 tarefa ficou aqui porque repete" : `${aa.retidos} tarefas ficaram aqui porque repetem`} a agenda ou ${aa.retidos === 1 ? "passa" : "passam"} do tempo do dia.` : "";
  if (aa && entrou.length) {
    const nome = (NIVEIS[aa.nivel] || NIVEIS.assistido).nome;
    if (reg && reg.desfeitaEm) return `O que o modo ${nome} aplicou sozinho nesta análise foi desfeito.`;
    const n = entrou.reduce((s, [, k]) => s + k, 0);
    return `Modo ${nome}: ${listaNatural(entrou.map(([t, k]) => t === "metas" ? "as metas" : qtd(k, t)))} já ${n === 1 ? "entrou" : "entraram"} direto nos destinos nesta análise (desfazer em Quanto o Mentor faz sozinho).${retidos}`;
  }
  if (aa) return `Modo ${(NIVEIS[aa.nivel] || NIVEIS.assistido).nome}: nada entrou sozinho nesta análise.${retidos}`;
  if (nivel === "assistido") return "Modo Assistido: o Mentor não aplica nada sozinho.";
  const tipos = [...tiposAutomaticos(cfg)].map((t) => TIPOS_PLANO[t]);
  return `Modo ${NIVEIS[nivel].nome}: nesta proposta, nada entrou sozinho. A partir da próxima análise, ${listaNatural(tipos)} entram direto nos destinos, menos o que repete a agenda ou passa do tempo do dia.`;
}
// Avisos no cartão da proposta: o que a autonomia já aplicou e o que o app tirou por repetir a agenda.
function avisosPropostaHTML(store, plano, todos) {
  const l = [];
  if (plano.autoAplicado) l.push(esc(autoTexto(store, plano)));
  const tirados = todos.filter((x) => x.fora && x.tiradoPeloApp).length;
  if (tirados) l.push(`O app tirou ${tirados === 1 ? "1 tarefa que repetia" : `${tirados} tarefas que repetiam`} a sua agenda; veja em Ver e ajustar os itens.`);
  return l.length ? `<div class="mt-avisos">${l.map((t) => `<p class="mt-modo">${t}</p>`).join("")}</div>` : "";
}
// Conferência da análise (src/mentor-conferencia.js): o que o app tirou e por quê.
const cortesDe = (plano) => (plano && plano.conferencia && plano.conferencia.cortes) || [];
function conferenciaHTML(plano) {
  const c = cortesDe(plano);
  if (!c.length) return "";
  return `<div class="mt-confere"><p class="mt-leve-t">Conferido pelo app</p><p class="muted small">Tirei da resposta da IA o que os seus dados não sustentam:</p><ul>${c.map((x) => `<li><span class="mt-confere-m">${esc(x.motivo)}</span><s>${esc(x.antes)}</s>${x.depois ? `<span>ficou: ${esc(x.depois)}</span>` : "<span>a frase saiu</span>"}</li>`).join("")}</ul></div>`;
}

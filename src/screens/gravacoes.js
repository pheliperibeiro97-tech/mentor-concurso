// AULAS GRAVADAS (Onda 8, 29/11/2026). Gravar a aula (blocos de 1 minuto), importar MP3/WAV/M4A
// (MP3 e WAV longos viram partes de 5 minutos), ouvir, nomear, ligar a um tópico e apagar. O
// áudio fica neste aparelho; o espaço usado fica à vista, com limite. Regras em src/gravacao.js.
//
// Parte 2: transcrição pelo Gemini (src/transcricao.js), retomável trecho a trecho, editável à
// mão, com os trechos duvidosos marcados; notas presas ao minuto da aula (durante a gravação,
// pelo indicador, ou ouvindo); "ouvir neste ponto" a partir da transcrição e do chat.

import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { bindActions, toast, header, confirmar, pedirTexto, escolherTopico, escolher, vazio } from "../ui.js";
import { esc, humanizarErroIA } from "../util.js";
import { abasMateriaisHTML, ligarAbasMateriais } from "../materiais-abas.js";
import { icone } from "../icones.js";
import { iniciarGravacao, guardarBloco, lerBloco, mimePreferido, partesDoArquivo } from "../gravacao.js";
import { fmtTempo, iniciosDosBlocos, situacao, custoEstimadoUSD, carregarTranscricao, transcricaoEmMemoria, assinatura } from "../transcricao.js";
import { totalItens } from "../comparacao.js";

let sessao = null; // { id, ctrl, inicio } — sobrevive à troca de tela
let tocando = null; // { audio, urls, id, n, inicios }
let transcrevendo = null; // { id, feitos, total, parar }
let aberta = null; // gravação com a transcrição aberta
let comparando = null; // gravação sendo comparada com o material
let importando = null; // gravação cujas partes ainda estão sendo guardadas
let appRef = null;
const tentadas = new Set(); // transcrições que já tentei carregar do blob nesta sessão
const MB = 1024 * 1024;
const tam = (b) => (b < 0.1 * MB ? `${Math.round(b / 1024)} KB` : `${(b / MB).toFixed(1).replace(".", ",")} MB`);
const dataLocal = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR"); };
// Duração por extenso ("45 s", "12 min", "1 h 05 min"): "12:00" parecia hora do relógio.
const dur = (s) => { s = Math.round(Number(s) || 0); if (s < 60) return `${s} s`; const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`; };
const usd = (v) => (v < 0.01 ? "menos de US$ 0,01" : `US$ ${v.toFixed(2).replace(".", ",")}`);
const naTela = (app) => app && app.rotaAtual === "gravacoes";

// Indicador SEMPRE visível enquanto grava (fora do #app: não some ao trocar de tela).
function indicador(app) {
  let el = document.getElementById("grav-indicador");
  if (!sessao) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div");
    el.id = "grav-indicador";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="grav-ponto"></span> <span class="grav-tempo">Gravando 0:00</span>
      <button type="button" class="btn btn-sm btn-ghost" data-grav-anotar data-tip="Nota presa a este minuto da aula.">${icone("sticky-note")} Anotar</button>
      <button type="button" class="btn btn-sm btn-ghost" data-grav-parar>${icone("circle-stop")} Parar</button>`;
    el.querySelector("[data-grav-parar]").addEventListener("click", () => pararGravacao(app));
    el.querySelector("[data-grav-anotar]").addEventListener("click", () => anotarGravando(app));
    document.body.appendChild(el);
    const tic = () => { if (!sessao) return; el.querySelector(".grav-tempo").textContent = "Gravando " + fmtTempo((Date.now() - sessao.inicio) / 1000); setTimeout(tic, 1000); };
    tic();
  }
}
async function anotarGravando(app) {
  if (!sessao) return;
  const id = sessao.id;
  const t = (Date.now() - sessao.inicio) / 1000; // o minuto é o do clique, não o de quando terminar de digitar
  const txt = await pedirTexto(`Nota em ${fmtTempo(t)} da aula:`, { multilinha: true });
  if (txt && String(txt).trim()) { app.store.anotarNaAula(id, t, txt); toast(`Nota guardada em ${fmtTempo(t)}.`, "ok"); }
}

async function comecarGravacao(app) {
  const { store } = app;
  if (sessao) return toast("Já há uma gravação em andamento.", "erro");
  if (mimePreferido() === null) return toast("Este navegador não grava áudio. Importe o arquivo da aula.", "erro");
  if (store.espacoAudio().cheio) return toast("O limite de espaço para áudio foi atingido. Apague gravações antigas ou aumente o limite.", "erro");
  if (!store.get().config.audioConsentimentoEm) {
    const ok = await confirmar("Antes de gravar:\n\n• A aula pode envolver outras pessoas (professor, colegas). Grave só para uso pessoal de estudo e respeite as regras do curso.\n\n• O navegador vai pedir acesso ao MICROFONE. O áudio fica neste aparelho; não vai para a nuvem.\n\n• A gravação é salva a cada minuto: se algo interromper (uma ligação, a tela bloqueada), você perde no máximo o último minuto, e o app avisa.\n\nComeçar?");
    if (!ok) return;
    store.setConfig({ audioConsentimentoEm: new Date().toISOString() });
  }
  const g = store.novaGravacao({ titulo: `Aula de ${new Date().toLocaleDateString("pt-BR")} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`, origem: "gravada", mime: mimePreferido() });
  try {
    const ctrl = await iniciarGravacao({
      aoBloco: async (n, blob, seg) => { await guardarBloco(g.id, n, blob); store.registrarBlocoGravacao(g.id, seg, blob.size); },
      aoParar: ({ interrompida, motivo }) => {
        sessao = null;
        indicador(app);
        if (interrompida) { store.marcarInterrupcaoGravacao(g.id, motivo); toast(`A gravação parou: ${motivo}. O que foi gravado até o último minuto está salvo.`, "erro"); }
        else toast("Gravação salva.", "ok");
        if (naTela(app)) app.refresh();
      },
    });
    sessao = { id: g.id, ctrl, inicio: Date.now() };
    indicador(app);
    app.refresh();
  } catch (e) {
    store.removerGravacao(g.id);
    toast(e && e.name === "NotAllowedError" ? "Sem permissão para o microfone. Libere nas configurações do navegador e tente de novo." : `Não consegui gravar: ${e.message}`, "erro");
  }
}
function pararGravacao() { if (sessao) sessao.ctrl.parar(); }

const duracaoDe = (blob) => new Promise((ok) => {
  const a = document.createElement("audio");
  const url = URL.createObjectURL(blob);
  const fim = (v) => { URL.revokeObjectURL(url); ok(v); };
  a.preload = "metadata";
  a.onloadedmetadata = () => fim(Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : 0);
  a.onerror = () => fim(0);
  a.src = url;
});

async function importarAudio(app, arquivo) {
  const { store } = app;
  if (!arquivo) return;
  const ehVideo = /^video\//.test(arquivo.type) || /\.mp4$/i.test(arquivo.name);
  if (!/^audio\//.test(arquivo.type) && !ehVideo && !/\.(mp3|wav|m4a|aac)$/i.test(arquivo.name)) return toast("Escolha um arquivo de áudio (MP3, M4A, WAV, AAC) ou um vídeo MP4.", "erro");
  const partes = await partesDoArquivo(arquivo);
  // Vídeo: guarda só o áudio. Se não deu para tirar (vídeo sem AAC), não guarda o vídeo inteiro.
  if (ehVideo && partes.length === 1 && partes[0].blob === arquivo) return toast("Não consegui tirar o áudio deste vídeo. Converta para MP3 ou M4A e importe de novo.", "erro");
  // O limite conta o que vai ser GUARDADO (de um vídeo, só o áudio), não o arquivo escolhido.
  const esp = store.espacoAudio();
  if (esp.usado + partes.reduce((a, p) => a + p.blob.size, 0) > esp.limite) return toast("Este áudio passa do limite de espaço para áudio. Apague gravações antigas ou aumente o limite.", "erro");
  const g = store.novaGravacao({ titulo: arquivo.name.replace(/\.[^.]+$/, ""), origem: "importada", mime: (partes[0] && partes[0].blob.type) || arquivo.type || "audio/mpeg" });
  importando = g.id;
  if (naTela(app)) app.refresh();
  try {
    for (let n = 0; n < partes.length; n++) {
      const p = partes[n];
      const seg = p.seg != null ? p.seg : await duracaoDe(p.blob);
      await guardarBloco(g.id, n, p.blob);
      store.registrarBlocoGravacao(g.id, seg, p.blob.size);
    }
  } finally {
    importando = null;
  }
  toast(partes.length > 1 ? `Áudio importado em ${partes.length} partes de até 5 minutos.` : "Áudio importado.", "ok");
  app.refresh();
}

// ---- Player: blocos em sequência, a partir de qualquer ponto -------------------------------
async function tocar(app, id, t = 0) {
  pararSom();
  const g = app.store.gravacoes().find((x) => x.id === id);
  if (g && !app.store.audioAqui(g)) return toast("O áudio desta aula está no aparelho em que ela foi gravada; aqui há só a transcrição.", "erro");
  if (!g || !g.blocos) return;
  const inicios = iniciosDosBlocos(g);
  let n0 = 0;
  for (let n = 0; n < inicios.length; n++) if (inicios[n] <= t) n0 = n;
  const urls = [];
  for (let n = 0; n < g.blocos; n++) { const b = await lerBloco(id, n); urls.push(b ? URL.createObjectURL(b) : null); }
  if (!urls.some(Boolean)) return toast("Não encontrei o áudio desta gravação neste aparelho.", "erro");
  const audio = new Audio();
  const toc = { audio, urls, id, n: n0, inicios };
  const ir = (n, desloc) => {
    while (n < urls.length && !urls[n]) n++;
    if (n >= urls.length) { pararSom(); if (naTela(app)) app.refresh(); return; }
    toc.n = n;
    audio.src = urls[n];
    if (desloc > 0.5) audio.addEventListener("loadedmetadata", () => { try { audio.currentTime = desloc; } catch (_) {} }, { once: true });
    audio.play().catch(() => {});
  };
  audio.onended = () => { if (tocando === toc) ir(toc.n + 1, 0); };
  tocando = toc;
  ir(n0, t - (inicios[n0] || 0));
  if (naTela(app)) app.refresh();
}
function pararSom() {
  if (tocando) { tocando.audio.pause(); tocando.urls.forEach((u) => u && URL.revokeObjectURL(u)); tocando = null; }
}
const tempoAtual = () => (tocando ? (tocando.inicios[tocando.n] || 0) + (tocando.audio.currentTime || 0) : 0);

// ---- Transcrição ---------------------------------------------------------------------------
// Na primeira vez que o áudio ou a transcrição de uma aula iria ao Google: qual é a chave?
// Devolve false se o aluno desistiu.
async function garantirAceite(store, g) {
  if (store.transcricaoAceita()) return true;
  // O app vai ser repassado: a chave GRATUITA do AI Studio tem de funcionar. A escolha é do
  // aluno, com as consequências de cada uma por extenso (treino, cota, custo).
  const plano = await escolher(
    "A transcrição manda o áudio da aula ao Google (Gemini), com a SUA chave, em pedaços de até 5 minutos. Se algo falhar, o que já foi transcrito fica e você continua depois.\n\nQual é a sua chave do Gemini?",
    [
      { value: "gratuito", label: "Gratuita (Google AI Studio)", desc: "Sem cobrança. O Google pode usar o áudio enviado para melhorar os produtos dele, inclusive treinar modelos: pense nisso antes de mandar aula de cursinho. Há limite de pedidos por dia: aula longa pode levar mais de um dia." },
      { value: "pago", label: "Paga (faturamento ativo)", desc: `O Google não usa o áudio para treino. Custo estimado: cerca de US$ 0,09 por hora de aula (esta: ${usd(custoEstimadoUSD(g.duracaoSeg))}), contado no seu teto de gasto.` },
    ],
    { lista: true }
  );
  if (!plano) return false;
  store.setConfig({ iaPlano: plano, transcricaoAceiteEm: new Date().toISOString() });
  return true;
}

async function transcrever(app, id) {
  const { store } = app;
  if (transcrevendo) return toast("Já há uma transcrição em andamento.", "erro");
  const g = store.gravacoes().find((x) => x.id === id);
  if (!g) return;
  if (!(await garantirAceite(store, g))) return;
  transcrevendo = { id, feitos: (g.transcricao && g.transcricao.feitos) || 0, total: g.blocos, parar: false };
  if (naTela(app)) app.refresh();
  try {
    const s = await store.transcreverGravacao(id, {
      onProgress: (f, t) => { if (!transcrevendo) return; transcrevendo.feitos = f; transcrevendo.total = t; atualizarProgresso(); },
      parar: () => !!(transcrevendo && transcrevendo.parar),
    });
    if (s.completa) { aberta = id; toast(s.duvidosos ? `Transcrição pronta. ${s.duvidosos} ${s.duvidosos === 1 ? "trecho marcado" : "trechos marcados"} para conferir.` : "Transcrição pronta.", "ok"); }
    else toast(`Transcrição pausada em ${s.feitos} de ${s.total} trechos. Use Continuar para seguir de onde parou.`, "ok");
  } catch (e) {
    const msg = e && (e.code === "TETO_IA" || e.code === "GRANDE_DEMAIS" || e.code === "IA_OFFLINE" || e.code === "COTA") ? e.message : humanizarErroIA(e);
    toast(`A transcrição parou: ${msg} Os trechos já feitos ficam.`, "erro");
  } finally {
    transcrevendo = null;
    if (naTela(app)) app.refresh();
  }
}
function atualizarProgresso() {
  if (!transcrevendo) return;
  const el = document.querySelector(`[data-progresso="${transcrevendo.id}"]`);
  if (el) el.textContent = `Transcrevendo ${transcrevendo.feitos} de ${transcrevendo.total} ${transcrevendo.total === 1 ? "trecho" : "trechos"}…`;
}

function painelTranscricao(store, st, g) {
  const dados = transcricaoEmMemoria(g.id);
  const itens = [];
  if (dados) {
    for (const n of Object.keys(dados.blocos).map(Number).sort((a, b) => a - b)) {
      (dados.blocos[n] || []).forEach((s, i) => itens.push({ tipo: "seg", t: s.t, n, i, s }));
    }
  }
  for (const nt of g.notas || []) itens.push({ tipo: "nota", t: nt.t, nt });
  itens.sort((a, b) => a.t - b.t || (a.tipo === "nota" ? 1 : -1));
  const sug = !g.topicoId && store.sugerirTopicoDaAula(g.id);
  const nomeSug = sug && (st.topicos.find((t) => t.id === sug.topicoId) || {}).nome;
  // Sem o áudio neste aparelho (gravado em outro), o tempo é só referência.
  const tempoBtn = (t) => (store.audioAqui(g)
    ? `<button class="lnk grav-t" data-action="grav-ouvir-em" data-id="${esc(g.id)}" data-t="${t}">${fmtTempo(t)}</button>`
    : `<span class="grav-t muted">${fmtTempo(t)}</span>`);
  return `<div class="grav-transcricao" data-painel="${esc(g.id)}">
    <div class="grav-tr-topo">
      <span class="small muted">${dados ? "Transcrição automática: confira os trechos marcados; clique no texto para corrigir." : "Notas desta aula."}</span>
      <span class="spacer"></span>
      ${store.audioAqui(g) ? `<button class="btn btn-soft btn-sm" data-action="grav-anotar" data-id="${esc(g.id)}" data-tip="Nota presa ao ponto em que o áudio está tocando.">${icone("sticky-note")} Anotar neste ponto</button>` : ""}
    </div>
    ${dados ? blocoComparacao(g) : ""}
    ${nomeSug ? `<p class="small grav-sugestao">${icone("tag")} Pelo conteúdo, esta aula parece ser de <b>${esc(nomeSug.slice(0, 80))}</b>. <button class="lnk" data-action="grav-aceitar-topico" data-id="${esc(g.id)}" data-top="${esc(sug.topicoId)}">ligar a este tópico</button></p>` : ""}
    ${itens.length ? itens.map((x) => x.tipo === "nota"
      ? `<div class="grav-nota">${tempoBtn(x.t)} <span class="origem-rotulo origem-voce">Você anotou</span> <span class="grav-nota-txt">${esc(x.nt.texto)}</span> <button class="lnk lnk-danger small" data-action="grav-nota-apagar" data-id="${esc(g.id)}" data-nota="${esc(x.nt.id)}">apagar</button></div>`
      : `<div class="grav-seg${x.s.duvidoso ? " duvidoso" : ""}">${tempoBtn(x.t)} <span class="grav-seg-txt" contenteditable="true" spellcheck="true" data-grav="${esc(g.id)}" data-n="${x.n}" data-i="${x.i}"${x.s.duvidoso ? ` data-tip="A IA não ouviu este trecho com segurança: confira ouvindo."` : ""}>${esc(x.s.texto)}</span>${x.s.editado ? ` <span class="muted small">(corrigido)</span>` : ""}</div>`
    ).join("") : `<p class="small muted">Nada ainda. Transcreva a aula ou toque <b>Ouvir</b> e anote no ponto em que estiver.</p>`}
  </div>`;
}

// AULA × MATERIAL (src/comparacao.js): cada coisa com a sua origem à vista.
function blocoComparacao(g) {
  const c = g.comparacao;
  const btn = comparando === g.id
    ? `<span class="small grav-tr-status"><span class="orb orb-xs is-thinking" aria-hidden="true"></span> Comparando com o material…</span>`
    : `<button class="btn btn-soft btn-sm" data-action="grav-comparar" data-id="${esc(g.id)}">${icone("arrow-left-right")} ${c ? "Refazer a comparação" : "Comparar com o material"}</button>`;
  if (!c) return `<div class="grav-comp grav-comp-vazia"><span class="small muted">Compare o que o professor disse com a sua apostila: o que bate, o que só a aula trouxe, o que só o material traz e onde os dois divergem.</span><span class="spacer"></span>${btn}</div>`;
  const tempo = (t) => `<button class="lnk origem-ref" data-action="grav-ouvir-em" data-id="${esc(g.id)}" data-t="${t}" data-tip="Ouvir a aula neste ponto.">${icone("play")} ${fmtTempo(t)}</button>`;
  const pag = (m) => `<button class="lnk origem-ref" data-action="grav-abrir-pagina" data-fonte="${esc(m.fonteId)}" data-pag="${m.pagina || 1}" data-tip="Abrir o material nesta página.">${icone("book-open")} ${esc(String(m.titulo || "Material").slice(0, 50))}${m.pagina ? `, pág. ${m.pagina}` : ""}</button>`;
  const item = (it, grupo) => `<li class="grav-comp-item">
      <p class="u-m-0">${esc(it.texto)}${it.tipo ? ` <span class="chip-tipo">${esc(it.tipo)}</span>` : ""}</p>
      ${grupo === "divergencias" ? `
        ${it.professor ? `<p class="small u-m-0"><span class="origem-rotulo origem-prof">Professor disse</span> ${esc(it.professor)}</p>` : ""}
        ${it.materialDiz ? `<p class="small u-m-0"><span class="origem-rotulo origem-mat">Material diz</span> ${esc(it.materialDiz)}</p>` : ""}
        ${it.observacao ? `<p class="small u-m-0 origem-ia-txt"><span class="origem-rotulo origem-ia">IA inferiu</span> ${esc(it.observacao)}</p>` : ""}` : ""}
      <p class="small u-m-0 grav-comp-refs">
        ${it.aula.length ? `<span class="origem-rotulo origem-prof">Professor disse</span> ${it.aula.map(tempo).join(" ")}` : ""}
        ${it.material.length ? `<span class="origem-rotulo origem-mat">Material diz</span> ${it.material.map(pag).join(" ")}` : ""}
      </p>
    </li>`;
  const secao = (grupo, titulo, desc, abrir) => (c[grupo] && c[grupo].length
    ? `<details class="grav-comp-grupo" data-grupo="${grupo}"${abrir ? " open" : ""}><summary><b>${titulo}</b> <span class="muted small">(${c[grupo].length})${desc ? " · " + desc : ""}</span></summary><ul>${c[grupo].map((it) => item(it, grupo)).join("")}</ul></details>`
    : "");
  return `<div class="grav-comp">
    <div class="grav-tr-topo"><b>${icone("arrow-left-right")} Aula × material</b><span class="small muted">${dataLocal(c.em)} · ${c.paginas} ${c.paginas === 1 ? "página" : "páginas"} ${c.todoMaterial ? "do seu material inteiro (a aula não está ligada a um tópico com material)" : "do material do tópico"} · tempos e páginas conferidos</span><span class="spacer"></span>${btn}</div>
    ${totalItens(c) ? "" : `<p class="small muted u-m-0">A IA não apontou nada com referência que eu pudesse conferir.</p>`}
    ${secao("divergencias", "Divergências", "professor e material dizem coisas diferentes: confira antes de decorar", true)}
    ${secao("soNaAula", "Só na aula", "dicas, exemplos e ênfases do professor", true)}
    ${secao("soNoMaterial", "Só no material", "o que a aula não tocou", false)}
    ${secao("emComum", "Em comum", "", false)}
    <p class="small muted u-m-0 grav-comp-legenda"><span class="origem-rotulo origem-prof">Professor disse</span> tempo da aula · <span class="origem-rotulo origem-mat">Material diz</span> página da apostila · <span class="origem-rotulo origem-voce">Você anotou</span> as suas notas · <span class="origem-rotulo origem-ia">IA inferiu</span> explicação provável, não verificada</p>
  </div>`;
}

function itemHTML(store, st, g) {
  const aqui = store.audioAqui(g);
  const gravando = (sessao && sessao.id === g.id) || importando === g.id; // importando: ainda chegando, como na gravação
  const tr = g.transcricao || null;
  const dados = transcricaoEmMemoria(g.id);
  // Fora da memória (ainda carregando, ou outro aparelho): vale o resumo gravado no estado.
  const s = dados ? situacao(g, dados) : { total: g.blocos || 0, feitos: (tr && tr.feitos) || 0, completa: !!(tr && g.blocos && tr.feitos >= g.blocos), duvidosos: (tr && tr.duvidosos) || 0 };
  const rodando = transcrevendo && transcrevendo.id === g.id;
  const nomeTop = g.topicoId && (st.topicos.find((x) => x.id === g.topicoId) || {}).nome;
  const temPainel = (tr && tr.feitos) || (g.notas && g.notas.length);
  const botaoTranscrever = !aqui || gravando || !g.blocos || s.completa || rodando ? ""
    : `<button class="btn btn-soft btn-sm" data-action="grav-transcrever" data-id="${esc(g.id)}" data-tip="${store.planoIA() === "gratuito" ? "Gemini com a sua chave gratuita: sem cobrança, dentro da cota diária." : `Gemini com a sua chave. Estimativa na chave paga: ${usd(custoEstimadoUSD(g.duracaoSeg))}.`}">${icone("file-text")} ${s.feitos ? `Continuar a transcrição (${s.feitos} de ${s.total})` : "Transcrever"}</button>`;
  return `<div class="card grav-item" data-grav="${esc(g.id)}">
    <div class="grav-topo">
      <b class="grav-titulo">${esc(g.titulo)}</b>
      <span class="muted small">${dataLocal(g.criadoEm)}${gravando ? "" : ` · ${dur(g.duracaoSeg || 0)} · ${g.origem === "importada" ? (g.blocos > 1 ? `importada, ${g.blocos} partes` : "importada") : `${g.blocos} ${g.blocos === 1 ? "bloco" : "blocos"} de 1 min`} · ${tam(g.bytes || 0)}`}</span>
    </div>
    ${importando === g.id ? `<p class="small grav-tr-status"><span class="orb orb-xs is-thinking" aria-hidden="true"></span> importando…</p>` : gravando ? `<p class="small grav-ao-vivo">● gravando agora… (salvo a cada minuto)</p>` : ""}
    ${g.interrompida ? `<p class="small grav-aviso">${icone("triangle-alert")} A gravação parou sozinha (${esc(g.interrompida)}). O que foi salvo até o último minuto está aqui.</p>` : ""}
    ${!aqui ? `<p class="small muted">${icone("info")} O áudio desta aula está no aparelho em que ela foi gravada${tr && tr.feitos ? "; aqui você tem a transcrição e as notas" : ". A transcrição, quando feita lá, aparece aqui"}.</p>` : ""}
    ${s.feitos && !rodando ? `<p class="small grav-tr-status">${icone("file-text")} ${s.completa ? "Transcrita" : `Transcrita em parte (${s.feitos} de ${s.total} trechos)`}${s.duvidosos ? ` · <span class="grav-aviso">${s.duvidosos} ${s.duvidosos === 1 ? "trecho" : "trechos"} para conferir</span>` : ""}</p>` : ""}
    ${tr && tr.erro && !rodando && !s.completa ? `<p class="small grav-aviso">${icone("triangle-alert")} A última transcrição parou: ${esc(tr.erro)}</p>` : ""}
    ${rodando ? `<p class="small grav-tr-status"><span class="orb orb-xs is-thinking" aria-hidden="true"></span> <span data-progresso="${esc(g.id)}">Transcrevendo ${transcrevendo.feitos} de ${transcrevendo.total} ${transcrevendo.total === 1 ? "trecho" : "trechos"}…</span> <button class="lnk" data-action="grav-tr-parar">pausar</button></p>` : ""}
    <div class="grav-acoes">
      ${tocando && tocando.id === g.id ? `<button class="btn btn-soft btn-sm" data-action="grav-pausar">${icone("pause")} Parar</button>` : `<button class="btn btn-soft btn-sm" data-action="grav-tocar" data-id="${esc(g.id)}" ${g.blocos && aqui ? "" : "disabled"}>${icone("play")} Ouvir</button>`}
      ${botaoTranscrever}
      ${s.feitos && !rodando ? `<button class="btn btn-ia btn-sm" data-action="grav-gerar" data-id="${esc(g.id)}" data-tip="Resumo, questões, flashcards ou mapa desta aula (dá para juntar com apostilas, lei e juris).">${icone("sparkles")} Gerar</button>` : ""}
      ${temPainel ? `<button class="btn btn-ghost btn-sm" data-action="grav-ver" data-id="${esc(g.id)}">${icone(aberta === g.id ? "chevron-up" : "chevron-down")} ${aberta === g.id ? "Fechar" : (tr && tr.feitos ? "Ver transcrição" : "Ver notas")}</button>` : ""}
      <button class="lnk" data-action="grav-topico" data-id="${esc(g.id)}">${nomeTop ? esc(nomeTop.slice(0, 60)) : "ligar a um tópico"}</button>
      · <button class="lnk" data-action="grav-renomear" data-id="${esc(g.id)}">renomear</button>
      · <button class="lnk lnk-danger" data-action="grav-apagar" data-id="${esc(g.id)}" ${gravando || rodando ? "disabled" : ""}>apagar</button>
    </div>
    ${aberta === g.id && temPainel ? painelTranscricao(store, st, g) : ""}
  </div>`;
}

export default function renderGravacoes(root, app) {
  appRef = app;
  const { store } = app;
  const st = store.get();
  const lista = store.gravacoes();
  const esp = store.espacoAudio();
  // Transcrições ainda fora da memória: carrega do blob e redesenha uma vez.
  // Transcrições fora da memória, ou com assinatura diferente da do estado (outro aparelho
  // transcreveu ou corrigiu): carrega (do blob ou do cofre) e redesenha uma vez por versão.
  const chaveV = (g) => g.id + "#" + (g.transcricao.hash || "");
  const faltam = lista.filter((g) => g.transcricao && g.transcricao.feitos && !tentadas.has(chaveV(g)) && (!transcricaoEmMemoria(g.id) || (g.transcricao.hash && assinatura(transcricaoEmMemoria(g.id)) !== g.transcricao.hash)));
  if (faltam.length) {
    faltam.forEach((g) => tentadas.add(chaveV(g)));
    Promise.all(faltam.map((g) => carregarTranscricao(g.id, g.transcricao.hash || null))).then(() => { if (naTela(app)) app.refresh(); });
  }
  root.innerHTML = `
    ${header("Aulas gravadas", "Grave a aula ou importe o áudio, transcreva e anote no minuto certo. O áudio fica neste aparelho.", abasMateriaisHTML("gravacoes"))}
    <div class="barra-acoes">
      ${sessao ? `<button class="btn btn-primary btn-sm" data-action="grav-parar">${icone("circle-stop")} Parar a gravação</button>` : `<button class="btn btn-primary btn-sm" data-action="grav-comecar">${icone("mic")} Gravar aula</button>`}
      <label class="btn btn-ghost btn-sm btn-file" data-tip="MP3, M4A, WAV ou AAC; de um vídeo MP4, o app guarda só o áudio.">${icone("upload")} Importar áudio ou vídeo
        <input id="grav-arquivo" type="file" accept="audio/*,video/mp4,.mp3,.wav,.m4a,.aac,.mp4" hidden />
      </label>
      <span class="spacer"></span>
      <span class="small muted" data-tip="O áudio ocupa espaço só neste aparelho. Ao chegar no limite, o app não grava mais até você apagar gravações ou aumentar o limite.">${icone("audio-lines")} ${tam(esp.usado)} de ${Math.round(esp.limite / MB)} MB</span>
      <button class="lnk small" data-action="grav-limite">alterar limite</button>
    </div>
    <div class="lista-gravacoes">
      ${lista.length ? lista.map((g) => itemHTML(store, st, g)).join("") : vazio("Nenhuma aula gravada\nGrave a próxima aula ou importe o áudio de uma que você já tem.", "", icone("mic"))}
    </div>`;

  ligarAbasMateriais(root, app, "gravacoes");
  bindActions(root, {
    "grav-comecar": () => comecarGravacao(app),
    "grav-parar": () => pararGravacao(app),
    "grav-tocar": (el) => tocar(app, el.dataset.id),
    "grav-pausar": () => { pararSom(); app.refresh(); },
    "grav-ouvir-em": (el) => tocar(app, el.dataset.id, Number(el.dataset.t) || 0),
    "grav-transcrever": (el) => transcrever(app, el.dataset.id),
    "grav-tr-parar": () => { if (transcrevendo) { transcrevendo.parar = true; toast("Pausando: os trechos em andamento terminam e a transcrição para.", "ok"); } },
    "grav-gerar": (el) => {
      const g = (store.get().gravacoes || []).find((x) => x.id === el.dataset.id);
      abrirSeletorEscopo(app, { tipo: "resumo", titulo: `Gerar da aula “${String((g && g.titulo) || "aula").slice(0, 50)}”`, escolherTipo: true, preSel: ["aula:" + el.dataset.id], varias: true });
    },
    "grav-ver": (el) => { aberta = aberta === el.dataset.id ? null : el.dataset.id; app.refresh(); },
    "grav-anotar": async (el) => {
      const id = el.dataset.id;
      if (!(tocando && tocando.id === id)) return toast("Toque Ouvir (ou o tempo de um trecho) e anote no ponto em que o áudio estiver.", "erro");
      const t = tempoAtual();
      const txt = await pedirTexto(`Nota em ${fmtTempo(t)} da aula:`, { multilinha: true });
      if (txt && String(txt).trim()) { store.anotarNaAula(id, t, txt); app.refresh(); }
    },
    "grav-nota-apagar": async (el) => {
      if (!(await confirmar("Apagar esta nota?"))) return;
      store.removerNotaAula(el.dataset.id, el.dataset.nota);
      app.refresh();
    },
    "grav-aceitar-topico": (el) => { store.editarGravacao(el.dataset.id, { topicoId: el.dataset.top }); app.refresh(); },
    "grav-comparar": async (el) => {
      const id = el.dataset.id;
      if (comparando) return toast("Já há uma comparação em andamento.", "erro");
      const g = store.gravacoes().find((x) => x.id === id);
      if (!g || !(await garantirAceite(store, g))) return;
      comparando = id;
      app.refresh();
      try {
        const c = await store.compararAulaComMaterial(id);
        const n = totalItens(c);
        toast(n ? `Comparação pronta: ${c.divergencias.length} ${c.divergencias.length === 1 ? "divergência" : "divergências"}, ${c.soNaAula.length} só na aula.` : "Comparação feita, sem nada com referência conferida.", "ok");
      } catch (e) {
        toast(e && e.code === "TETO_IA" ? e.message : humanizarErroIA(e), "erro");
      } finally {
        comparando = null;
        if (naTela(app)) app.refresh();
      }
    },
    "grav-abrir-pagina": async (el) => {
      const { abrirLeitor } = await import("../leitor.js");
      abrirLeitor(app, el.dataset.fonte, Number(el.dataset.pag) || 1);
    },
    "grav-limite": async () => {
      const atual = Math.round(store.espacoAudio().limite / MB);
      const t = await pedirTexto("Limite de espaço para áudio neste aparelho, em MB (1 hora de aula gravada ocupa cerca de 15 MB):", { valor: String(atual) });
      if (t === null || t === undefined || t === "") return;
      const n = Math.round(Number(String(t).replace(",", ".")));
      if (!Number.isFinite(n) || n < 50 || n > 50000) return toast("Use um número entre 50 e 50000 MB.", "erro");
      store.setConfig({ audioLimiteMB: n });
      app.refresh();
    },
    "grav-renomear": async (el) => {
      const g = store.gravacoes().find((x) => x.id === el.dataset.id);
      const t = await pedirTexto("Nome da gravação:", { valor: g ? g.titulo : "" });
      if (t) { store.editarGravacao(el.dataset.id, { titulo: t }); app.refresh(); }
    },
    "grav-topico": async (el) => {
      const g = store.gravacoes().find((x) => x.id === el.dataset.id);
      const top = await escolherTopico(store.get(), "Ligar esta aula a qual tópico?", { atual: g && g.topicoId });
      if (top !== null && top !== undefined) { store.editarGravacao(el.dataset.id, { topicoId: top || null }); app.refresh(); }
    },
    "grav-apagar": async (el) => {
      if (!(await confirmar("Apagar esta gravação? O áudio, a transcrição e as notas saem deste aparelho e não dá para recuperar."))) return;
      if (tocando && tocando.id === el.dataset.id) pararSom();
      if (aberta === el.dataset.id) aberta = null;
      await store.removerGravacao(el.dataset.id);
      app.refresh();
    },
  });
  // Correção à mão: Enter confirma; ao sair do trecho, grava se mudou (vazio apaga o trecho).
  root.querySelectorAll(".grav-seg-txt").forEach((el) => {
    const original = el.textContent;
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } if (e.key === "Escape") { el.textContent = original; el.blur(); } });
    el.addEventListener("blur", async () => {
      const novo = el.textContent.replace(/\s+/g, " ").trim();
      if (novo === original.trim()) return;
      await store.editarTrechoTranscricao(el.dataset.grav, Number(el.dataset.n), Number(el.dataset.i), novo);
      app.refresh();
    });
  });
  root.querySelector("#grav-arquivo")?.addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; importarAudio(app, f); });
  indicador(app);
}

// "Ouvir neste ponto" vindo do chat (src/chat.js): abre esta tela tocando daquele ponto.
if (typeof window !== "undefined") {
  window.addEventListener("mentor:ouvir-aula", (e) => {
    const app = appRef || window.app;
    const { id, t } = (e && e.detail) || {};
    if (!app || !id) return;
    aberta = id;
    if (app.rotaAtual !== "gravacoes") app.navigate("gravacoes");
    tocar(app, id, Number(t) || 0);
  });
}

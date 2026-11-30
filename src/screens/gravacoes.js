// AULAS GRAVADAS (Onda 8, 29/11/2026). Gravar a aula (blocos de 1 minuto), importar MP3/WAV/M4A,
// ouvir, nomear, ligar a um tópico e apagar. O áudio fica neste aparelho; o espaço usado fica
// à vista, com limite. Regras de gravação em src/gravacao.js.

import { bindActions, toast, header, confirmar, pedirTexto, escolherTopico, vazio } from "../ui.js";
import { esc } from "../util.js";
import { icone } from "../icones.js";
import { iniciarGravacao, guardarBloco, lerBloco, mimePreferido } from "../gravacao.js";

let sessao = null; // { id, ctrl, inicio } — sobrevive à troca de tela
let tocando = null; // { audio, urls }
const MB = 1024 * 1024;
const tam = (b) => (b < 0.1 * MB ? `${Math.round(b / 1024)} KB` : `${(b / MB).toFixed(1).replace(".", ",")} MB`);
const dataLocal = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR"); };
const dur = (s) => { const m = Math.floor(s / 60), r = Math.round(s % 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(r).padStart(2, "0")}`; };

// Indicador SEMPRE visível enquanto grava (fora do #app: não some ao trocar de tela).
function indicador(app) {
  let el = document.getElementById("grav-indicador");
  if (!sessao) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div");
    el.id = "grav-indicador";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="grav-ponto"></span> <span class="grav-tempo">Gravando 0:00</span> <button type="button" class="btn btn-sm btn-ghost" data-grav-parar>${icone("circle-stop")} Parar</button>`;
    el.querySelector("[data-grav-parar]").addEventListener("click", () => pararGravacao(app));
    document.body.appendChild(el);
    const tic = () => { if (!sessao) return; el.querySelector(".grav-tempo").textContent = "Gravando " + dur((Date.now() - sessao.inicio) / 1000); setTimeout(tic, 1000); };
    tic();
  }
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
        if (app.rotaAtual === "gravacoes") app.refresh();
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

async function importarAudio(app, arquivo) {
  const { store } = app;
  if (!arquivo) return;
  if (!/^audio\//.test(arquivo.type) && !/\.(mp3|wav|m4a)$/i.test(arquivo.name)) return toast("Escolha um arquivo de áudio (MP3, WAV ou M4A).", "erro");
  const esp = store.espacoAudio();
  if (esp.usado + arquivo.size > esp.limite) return toast("Este arquivo passa do limite de espaço para áudio.", "erro");
  const g = store.novaGravacao({ titulo: arquivo.name.replace(/\.[^.]+$/, ""), origem: "importada", mime: arquivo.type || "audio/mpeg" });
  const seg = await new Promise((ok) => { const a = document.createElement("audio"); a.preload = "metadata"; a.onloadedmetadata = () => ok(Number.isFinite(a.duration) ? Math.round(a.duration) : 0); a.onerror = () => ok(0); a.src = URL.createObjectURL(arquivo); });
  await guardarBloco(g.id, 0, arquivo);
  store.registrarBlocoGravacao(g.id, seg, arquivo.size);
  toast("Áudio importado.", "ok");
  app.refresh();
}

// Toca os blocos em sequência (cada bloco é um arquivo).
async function tocar(app, id) {
  parar();
  const g = app.store.gravacoes().find((x) => x.id === id);
  if (!g || !g.blocos) return;
  const urls = [];
  for (let n = 0; n < g.blocos; n++) { const b = await lerBloco(id, n); if (b) urls.push(URL.createObjectURL(b)); }
  if (!urls.length) return toast("Não encontrei o áudio desta gravação neste aparelho.", "erro");
  const audio = new Audio();
  let i = 0;
  audio.onended = () => { i++; if (i < urls.length) { audio.src = urls[i]; audio.play(); } else parar(app); };
  audio.src = urls[0];
  tocando = { audio, urls, id };
  audio.play().catch(() => {});
  app.refresh();
}
function parar(app) {
  if (tocando) { tocando.audio.pause(); tocando.urls.forEach((u) => URL.revokeObjectURL(u)); tocando = null; }
  if (app) app.refresh();
}

export default function renderGravacoes(root, app) {
  const { store } = app;
  const st = store.get();
  const lista = store.gravacoes();
  const esp = store.espacoAudio();
  const nomeTop = (id) => { const t = id && st.topicos.find((x) => x.id === id); return t ? t.nome : null; };
  root.innerHTML = `
    ${header("Aulas gravadas", "Grave a aula ou importe o áudio. Fica neste aparelho; a transcrição vem a seguir.")}
    <div class="barra-acoes">
      ${sessao ? `<button class="btn btn-primary btn-sm" data-action="grav-parar">${icone("circle-stop")} Parar a gravação</button>` : `<button class="btn btn-primary btn-sm" data-action="grav-comecar">${icone("mic")} Gravar aula</button>`}
      <label class="btn btn-ghost btn-sm btn-file">${icone("upload")} Importar áudio (MP3, WAV, M4A)
        <input id="grav-arquivo" type="file" accept="audio/*,.mp3,.wav,.m4a" hidden />
      </label>
      <span class="spacer"></span>
      <span class="small muted" data-tip="O áudio ocupa espaço só neste aparelho. Ao chegar no limite, o app não grava mais até você apagar gravações ou aumentar o limite.">${icone("audio-lines")} ${tam(esp.usado)} de ${Math.round(esp.limite / MB)} MB</span>
      <button class="lnk small" data-action="grav-limite">alterar limite</button>
    </div>
    <div class="lista-gravacoes">
      ${lista.length ? lista.map((g) => `<div class="card grav-item" data-grav="${esc(g.id)}">
        <div class="grav-topo">
          <b class="grav-titulo">${esc(g.titulo)}</b>
          <span class="muted small">${dataLocal(g.criadoEm)}${sessao && sessao.id === g.id ? "" : ` · ${dur(g.duracaoSeg || 0)} · ${g.origem === "importada" ? "importada" : `${g.blocos} ${g.blocos === 1 ? "bloco" : "blocos"} de 1 min`} · ${tam(g.bytes || 0)}`}</span>
        </div>
        ${sessao && sessao.id === g.id ? `<p class="small grav-ao-vivo">● gravando agora… (salvo a cada minuto)</p>` : ""}
        ${g.interrompida ? `<p class="small grav-aviso">${icone("triangle-alert")} A gravação parou sozinha (${esc(g.interrompida)}). O que foi salvo até o último minuto está aqui.</p>` : ""}
        <div class="grav-acoes">
          ${tocando && tocando.id === g.id ? `<button class="btn btn-soft btn-sm" data-action="grav-pausar">${icone("pause")} Parar</button>` : `<button class="btn btn-soft btn-sm" data-action="grav-tocar" data-id="${esc(g.id)}" ${g.blocos ? "" : "disabled"}>${icone("play")} Ouvir</button>`}
          <button class="lnk" data-action="grav-topico" data-id="${esc(g.id)}">${nomeTop(g.topicoId) ? esc(nomeTop(g.topicoId).slice(0, 60)) : "ligar a um tópico"}</button>
          · <button class="lnk" data-action="grav-renomear" data-id="${esc(g.id)}">renomear</button>
          · <button class="lnk lnk-danger" data-action="grav-apagar" data-id="${esc(g.id)}" ${sessao && sessao.id === g.id ? "disabled" : ""}>apagar</button>
        </div>
      </div>`).join("") : vazio("Nenhuma aula gravada\nGrave a próxima aula ou importe o áudio de uma que você já tem.", "", icone("mic"))}
    </div>`;

  bindActions(root, {
    "grav-comecar": () => comecarGravacao(app),
    "grav-parar": () => pararGravacao(app),
    "grav-tocar": (el) => tocar(app, el.dataset.id),
    "grav-pausar": () => parar(app),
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
      if (!(await confirmar("Apagar esta gravação? O áudio sai deste aparelho e não dá para recuperar."))) return;
      if (tocando && tocando.id === el.dataset.id) parar();
      await store.removerGravacao(el.dataset.id);
      app.refresh();
    },
  });
  root.querySelector("#grav-arquivo")?.addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; importarAudio(app, f); });
  indicador(app);
}

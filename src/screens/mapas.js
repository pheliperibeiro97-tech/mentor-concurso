// Tela "Mapas mentais": cria (Gerar / import), lista (com filtro por tópico), abre,
// imprime (individual ou seleção), revisa (escada da memória) e gera flashcards/questões.
import { bindActions, toast, header, vazio, confirmar, escolher, escolherTopico, escolherTopicos, pedirTexto, avisoIA, imprimir, iconMapa, plural, campoEscolhaHTML } from "../ui.js";
import { esc, fmtData, todayISO } from "../util.js";
import { icone } from "../icones.js";
import { abrirMapaCompleto, gerarEAbrirMapa } from "../mapa-mental.js";
import { arquivoParaBase64 } from "../pdf.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { disciplinaDoDocumento, tituloCurtoDoc, ordenarDocumentos, GRUPO_AVULSOS } from "../estrutura.js";

let filtroTop = ""; // "" = todos · id de tópico · "sem" = sem tópico
let buscaMapa = ""; // F74 E6: busca no título e no tópico
const contarRamos = (n) => (n && n.ramos ? n.ramos.reduce((t, r) => t + 1 + contarRamos(r), 0) : 0);
function quandoRevisar(m, hoje) {
  if (!m.revisao || !m.revisao.proxima) return "";
  const d = Math.round((new Date(m.revisao.proxima + "T00:00:00") - new Date(hoje + "T00:00:00")) / 86400000);
  return d < 0 ? "revisão atrasada" : d === 0 ? "revisar hoje" : d === 1 ? "revisar amanhã" : `revisar em ${d} dias`;
}

function nomeTop(st, m) {
  if (!m.topicoId) return "";
  const t = st.topicos.find((x) => x.id === m.topicoId);
  if (!t) return "";
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return (d ? d.nome + " · " : "") + t.nome;
}

// Árvore → HTML (lista aninhada) para IMPRESSÃO.
function arvoreParaHTML(m) {
  const arv = m.arvore || {};
  const ramos = (rs) => (rs && rs.length ? `<ul>${rs.map((r) => `<li>${esc(r.titulo)}${ramos(r.ramos)}</li>`).join("")}</ul>` : "");
  // Mapas importados de arquivo guardam a imagem original — vai junto na impressão.
  // Na impressão sai só a árvore: a imagem original vive fora do estado e buscá-la aqui
  // tornaria a montagem do HTML assíncrona. Quem quer o original imprime pelo visualizador.
  const img = m.imgData ? `<div><img src="${m.imgData}" alt="" style="max-width:100%; margin-top:8px" /></div>` : "";
  return `<div class="mm-print-bloco"><h2>${esc(m.titulo || "Mapa mental")}</h2>${ramos(arv.ramos)}${img}</div>`;
}

// Outline (texto colado) → árvore {titulo, ramos[]}. Offline. Aceita indentação (espaços/tabs),
// marcadores (-, *, •) e títulos markdown (#). O 1º item é o tema central.
function parseOutline(texto) {
  const nodes = String(texto || "")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => {
      const indent = (l.match(/^[\t ]*/)[0] || "").replace(/\t/g, "  ").length;
      let txt = l.trim();
      const h = txt.match(/^(#{1,6})\s+(.*)$/);
      let nivel;
      if (h) { nivel = h[1].length - 1; txt = h[2].trim(); }
      else { txt = txt.replace(/^[-*•·]\s+/, "").trim(); nivel = Math.floor(indent / 2); }
      return { txt, nivel };
    })
    .filter((n) => n.txt);
  if (!nodes.length) return null;
  const root = { titulo: nodes[0].txt, ramos: [] };
  const pilha = [{ nivel: nodes[0].nivel, node: root }];
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const novo = { titulo: n.txt, ramos: [] };
    while (pilha.length > 1 && pilha[pilha.length - 1].nivel >= n.nivel) pilha.pop();
    pilha[pilha.length - 1].node.ramos.push(novo);
    pilha.push({ nivel: n.nivel, node: novo });
  }
  return root;
}

export default function renderMapas(root, app) {
  const { store } = app;
  const st = store.get();
  // Escopo vindo do "Hoje" (Revisar → deste tópico): pré-filtra pelo tópico.
  if (app.params && app.params.topicoId) {
    filtroTop = app.params.topicoId;
    app.params.topicoId = null;
  }
  const hoje = todayISO();
  const maps = st.mapasMentais.slice().sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || ""));
  const due = maps.filter((m) => m.revisao && m.revisao.proxima <= hoje);
  const qB = buscaMapa.trim().toLowerCase();
  const filtrados = maps.filter((m) => !qB || ((m.titulo || "") + " " + nomeTop(st, m)).toLowerCase().includes(qB)).filter((m) => {
    if (filtroTop === "") return true;
    if (filtroTop === "sem") return !m.topicoId;
    if (filtroTop.startsWith("disc:")) { // toda a disciplina
      const did = filtroTop.slice(5);
      const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
      return t ? t.disciplinaId === did : false;
    }
    return m.topicoId === filtroTop;
  });

  const sub = (m) => (nomeTop(st, m) ? ` <span class="muted small">${esc(nomeTop(st, m))}</span>` : "");
  const seloOrig = (m) => (store.temOriginalMapa(m) ? ` <span class="muted small" data-tip="Tem a imagem/PDF original (ver dentro do mapa).">${icone("image")} original</span>` : "");
  // Vínculo a tópico como CHIP clicável (mostra o tópico atual, ou "vincular a tópico" se não houver).
  const vincChip = (m) => `<button class="lnk mapa-vinc" data-action="vincular-topico" data-id="${m.id}" data-tip="Vincular ou alterar o tópico deste mapa.">${icone("link")} ${nomeTop(st, m) ? esc(nomeTop(st, m)) : "vincular a tópico"}</button>`;

  const cardRevisar = (m) => `<div class="card mapa-card">
      <div class="mapa-card-top"><b>${esc(m.titulo)}</b>${sub(m)}</div>
      <div class="barra-acoes">
        <button class="btn btn-soft btn-sm" data-action="abrir" data-id="${m.id}">Abrir e revisar</button>
        <span class="spacer"></span>
        <button class="btn-grad bg-esqueci" data-action="rev-esqueci" data-id="${m.id}" data-tip="Reinicia a escada (revisar amanhã).">Esqueci</button>
        <button class="btn-grad bg-lembrei" data-action="rev-ok" data-id="${m.id}" data-tip="Sobe um degrau na escada da memória.">Lembrei</button>
        <button class="btn-grad bg-facil" data-action="rev-facil" data-id="${m.id}" data-tip="Sobe dois degraus.">Fácil</button>
      </div>
    </div>`;

  // F74 E6: linha comum (título, tópico, nº de ramos, revisão, data), agrupada por disciplina.
  const cardMapa = (m) => {
    const ramos = contarRamos(m.arvore);
    const rev = quandoRevisar(m, hoje);
    return `<div class="mapa-linha" data-foco-id="${m.id}">
      <button type="button" class="mapa-chk" role="checkbox" aria-checked="false" data-id="${m.id}" aria-label="Selecionar para imprimir: ${esc(m.titulo)}">${icone("check")}</button>
      <button type="button" class="mapa-linha-txt" data-action="abrir" data-id="${m.id}" data-tip-pos="cima" data-tip="Abrir o mapa (revisar, imprimir, gerar flashcards e questões).">
        <span class="mapa-linha-tit">${esc(m.titulo)}${store.temOriginalMapa(m) ? ` <span class="muted small">${icone("image")} original</span>` : ""}</span>
        <span class="mapa-linha-meta">${ramos ? `<span>${plural(ramos, "ramo", "ramos")}</span>` : ""}${rev ? `<span class="${rev.startsWith("revisão atrasada") || rev === "revisar hoje" ? "is-vence" : ""}">${rev}</span>` : ""}<span>${fmtData((m.criadoEm || "").slice(0, 10))}</span></span>
      </button>
      ${vincChip(m)}
      <details class="doc-mais mapa-mais">
        <summary class="lnk" aria-label="Mais ações para este mapa">${icone("ellipsis")}</summary>
        <div class="doc-mais-pop" role="menu">
          <button class="menu-item" data-action="abrir" data-id="${m.id}"><span class="menu-ico">${icone("external-link")}</span> Abrir mapa</button>
          <button class="menu-item" data-action="vincular-topico" data-id="${m.id}"><span class="menu-ico">${icone("link")}</span> Vincular a tópico</button>
          <button class="menu-item lnk-danger" data-action="remover" data-id="${m.id}"><span class="menu-ico">${icone("trash-2")}</span> Remover</button>
        </div>
      </details>
    </div>`;
  };
  const discDoMapa = (m) => { const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null; return t ? st.disciplinas.find((d) => d.id === t.disciplinaId) : null; };
  const listaMapas = (lista) => {
    const g = new Map();
    for (const m of lista) { const d = discDoMapa(m); const k = d ? d.nome : "Sem tópico"; if (!g.has(k)) g.set(k, []); g.get(k).push(m); }
    const ks = [...g.keys()].sort((a, b) => (a === "Sem tópico") - (b === "Sem tópico") || a.localeCompare(b, "pt"));
    if (ks.length === 1) return `<div class="mapa-lista">${lista.map(cardMapa).join("")}</div>`;
    return ks.map((k) => `<h3 class="mapa-grupo-h">${esc(k)} <span class="cnt">${g.get(k).length}</span></h3><div class="mapa-lista">${g.get(k).map(cardMapa).join("")}</div>`).join("");
  };
  // Filtro por tópico (multitópico, como nas demais telas), agrupado por disciplina.
  const porDisc = {};
  st.topicos.forEach((t) => { (porDisc[t.disciplinaId] = porDisc[t.disciplinaId] || []).push(t); });
  const grupos = st.disciplinas
    .map((d) => {
      const tops = porDisc[d.id] || [];
      if (!tops.length) return "";
      return `<optgroup label="${esc(d.nome)}"><option value="disc:${d.id}" ${filtroTop === "disc:" + d.id ? "selected" : ""}>Toda a disciplina (${esc(d.nome)})</option>${tops.map((t) => `<option value="${t.id}" ${filtroTop === t.id ? "selected" : ""}>${esc(t.nome)}</option>`).join("")}</optgroup>`;
    })
    .join("");
  const nomeFiltro = filtroTop === "" ? "" : filtroTop === "sem" ? "Sem tópico" : filtroTop.startsWith("disc:") ? (st.disciplinas.find((d) => d.id === filtroTop.slice(5)) || {}).nome || "" : (st.topicos.find((t) => t.id === filtroTop) || {}).nome || "";
  const filtroHTML = `<label class="mapa-busca">${icone("search")}<input type="search" class="busca-input" data-mapa-busca value="${esc(buscaMapa)}" placeholder="Buscar mapa" aria-label="Buscar mapa pelo título ou tópico" /></label>
    ${campoEscolhaHTML({ acao: "mapa-filtro", rotulo: "Filtrar por tópico", texto: nomeFiltro, vazio: "Todos os tópicos" })}`;
  // Topo: IMPRIMIR — abre o MODO SELEÇÃO (os checkboxes só aparecem aí; fora disso ficam ocultos).
  const btnImprimirPadrao = `<button class="btn btn-ghost btn-sm" data-action="imprimir-modo" data-tip-pos="bottom" data-tip="Selecionar mapas para imprimir (ou todos do filtro).">${icone("printer")} Imprimir</button>`;
  const imprimirBtn = `<span class="mapa-print-actions">${btnImprimirPadrao}</span>
`;
  // Gerar fica na MESMA LINHA de "Todos os mapas".
  const gerarBtn = `<button class="btn btn-ia btn-sm" data-action="gerar-mapa" data-tip="Criar um mapa mental: por IA (tópico/material/resumo/tema/arquivo) ou colando uma estrutura escrita.">${icone("sparkles")} Gerar mapa mental</button>`;

  root.innerHTML = `
    ${header("Mapas mentais", "Suas ideias em árvore. Crie a partir de tópico, material, resumo, tema, arquivo ou do zero; revise na escada da memória e gere flashcards e questões a partir deles.", imprimirBtn)}
    ${due.length ? `<div class="card u-flex u-between u-wrap u-mb-16"><span>${icone("calendar-check")} <b>${due.length}</b> ${due.length === 1 ? "mapa vence" : "mapas vencem"} hoje. A fila do dia vive na Central de Revisões.</span><button class="btn btn-soft btn-sm" data-action="ir-central-mapas">Abrir a Central</button></div>` : ""}
    <div class="plano-h mapa-listhead" style="align-items:center">
      <h2>Todos os mapas</h2>
      <span class="cnt">${filtrados.length}${filtroTop ? ` de ${maps.length}` : ""}</span>
      <span class="sp"></span>
      ${maps.length ? filtroHTML : ""}
      ${gerarBtn}
    </div>
    ${
      filtrados.length
        ? listaMapas(filtrados)
        // O 2º parâmetro de vazio() é o slot do BOTÃO — aqui ia texto de instrução, que saía
        // como frase solta onde as outras telas mostram uma ação. A instrução passou para a
        // 2ª linha da mensagem (subtítulo) e o slot recebeu o mesmo botão da barra.
        : maps.length
          ? vazio("Nenhum mapa neste filtro\nTroque o filtro ou gere um novo mapa.", gerarBtn, iconMapa)
          : vazio(
              "Nenhum mapa mental ainda\nGere a partir de um tópico, material, resumo, tema livre ou arquivo, ou peça pelo Dossiê e pelo Mentor.",
              gerarBtn,
              iconMapa
            )
    }
  `;

  const abrir = (id) => { const m = store.get().mapasMentais.find((x) => x.id === id); if (m) abrirMapaCompleto(store, app, m); };

  // Caixa de seleção (para imprimir): o ✓ do app, um botão com aria-checked.
  root.querySelectorAll(".mapa-chk").forEach((b) => b.addEventListener("click", () => { const on = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", String(on)); b.classList.toggle("on", on); }));
  const busca = root.querySelector("[data-mapa-busca]");
  if (busca) { let tm = null; busca.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(() => { buscaMapa = busca.value; const pos = busca.selectionStart; app.refresh(); const nb = document.querySelector("[data-mapa-busca]"); if (nb) { nb.focus(); try { nb.setSelectionRange(pos, pos); } catch (_) {} } }, 180); }); }

  const sairSelecao = () => {
    root.classList.remove("mapas-sel");
    root.querySelectorAll(".mapa-chk.on").forEach((c) => { c.classList.remove("on"); c.setAttribute("aria-checked", "false"); });
    const cont = root.querySelector(".mapa-print-actions");
    if (cont) cont.innerHTML = btnImprimirPadrao;
  };
  bindActions(root, {
    "ir-central-mapas": () => app.navigate("revisoes"),
    "mapa-filtro": async () => {
      const opcoes = [{ value: "", label: "Todos os tópicos" }];
      for (const d of st.disciplinas) {
        const tops = st.topicos.filter((t) => t.disciplinaId === d.id);
        if (!tops.length) continue;
        opcoes.push({ value: "disc:" + d.id, label: `Toda a disciplina: ${d.nome}` });
        tops.forEach((t) => opcoes.push({ value: t.id, label: t.nome, desc: d.nome }));
      }
      opcoes.push({ value: "sem", label: "Sem tópico" });
      const v = await escolher("Filtrar mapas por tópico", opcoes, { lista: true });
      if (v == null) return;
      filtroTop = v; app.refresh();
    },
    abrir: (el) => abrir(el.getAttribute("data-id")),
    "print-um": (el) => { const m = store.get().mapasMentais.find((x) => x.id === el.getAttribute("data-id")); if (m) imprimir(`Mapa mental: ${m.titulo}`, arvoreParaHTML(m)); },
    // MODO SELEÇÃO: 1º clique revela os checkboxes; depois "Imprimir marcados" (ou Cancelar).
    "imprimir-modo": () => {
      root.classList.add("mapas-sel");
      const cont = root.querySelector(".mapa-print-actions");
      if (cont) cont.innerHTML = `<button class="btn btn-ghost btn-sm" data-action="marcar-todos">Marcar todos</button> <button class="btn btn-primary btn-sm" data-action="imprimir-fazer">${icone("printer")} Imprimir marcados</button> <button class="btn btn-ghost btn-sm" data-action="imprimir-cancelar">Cancelar</button>`;
      toast("Marque os mapas e toque em Imprimir marcados (nenhum marcado = todos do filtro).");
    },
    "imprimir-fazer": () => {
      const marcados = [...root.querySelectorAll(".mapa-chk.on")].map((c) => c.getAttribute("data-id"));
      const alvo = marcados.length ? filtrados.filter((m) => marcados.includes(m.id)) : filtrados;
      if (!alvo.length) return toast("Nada para imprimir.", "erro");
      imprimir(`Mapas mentais (${alvo.length})`, alvo.map(arvoreParaHTML).join('<hr class="print-sep"/>'));
      sairSelecao();
    },
    "imprimir-cancelar": () => sairSelecao(),
    "marcar-todos": (el) => {
      const chks = [...root.querySelectorAll(".mapa-chk")];
      const todosMarcados = chks.length > 0 && chks.every((c) => c.classList.contains("on"));
      chks.forEach((c) => { c.classList.toggle("on", !todosMarcados); c.setAttribute("aria-checked", String(!todosMarcados)); });
      el.textContent = todosMarcados ? "Marcar todos" : "Desmarcar todos";
    },
    "vincular-topico": async (el) => {
      const id = el.getAttribute("data-id");
      const m = st.mapasMentais.find((x) => x.id === id);
      // Seletor agrupado por disciplina (era uma lista flat de até 300 tópicos soltos).
      const escolhido = await escolherTopico(st, "Vincular a qual tópico?", { atual: m && m.topicoId });
      if (escolhido == null) return; // cancelou
      store.setTopicoMapa(id, escolhido === "" ? null : escolhido);
      toast("Vínculo de tópico atualizado.");
      app.refresh();
    },
    // Estúdio de geração (um material, várias fontes); as outras formas (tema livre, tópicos,
    // arquivo, montar à mão) ficam como atalhos dentro dele — sem a cascata de escolhas.
    "gerar-mapa": () => abrirSeletorEscopo(app, { tipo: "mapa", titulo: "Gerar mapa mental" }),
    // (Agendar/cancelar a revisão espaçada vivem no modal do mapa, em mapa-mental.js —
    // nenhum elemento desta lista emite "rev-agendar"/"rev-cancelar".)
    "rev-ok": (el) => { const d = store.revisarMapa(el.getAttribute("data-id"), "ok"); toast(`Boa! Próxima revisão em ${plural(d, "dia", "dias")}.`); app.refresh(); },
    "rev-facil": (el) => { const d = store.revisarMapa(el.getAttribute("data-id"), "facil"); toast(`Fácil! Próxima em ${plural(d, "dia", "dias")}.`); app.refresh(); },
    "rev-esqueci": (el) => { const d = store.revisarMapa(el.getAttribute("data-id"), "esqueci"); toast(`Sem problema. Revisar de novo em ${plural(d, "dia", "dias")}.`); app.refresh(); },
    remover: async (el) => { if (await confirmar("Remover este mapa mental?")) { store.removerMapaMental(el.getAttribute("data-id")); toast("Mapa removido."); app.refresh(); } },
  });
}


// Outras formas de criar um mapa (chamadas do Estúdio de geração): tema livre, tópicos do edital,
// arquivo (PDF/imagem lido pela Visão, guardando o original) ou montar à mão.
export async function abrirOutraFormaMapa(app, forma) {
  const { store } = app;
  if (forma === "manual") {
    const modo = await escolher("Como quer montar?", [
      { value: "outline", label: "Colar uma estrutura escrita", cls: "btn-primary" },
      { value: "zero", label: "Começar em branco" },
    ]);
    if (!modo) return;
    if (modo === "zero") {
      const m = store.addMapaMental({ titulo: "Novo mapa mental", arvore: { titulo: "Novo mapa mental", ramos: [] }, origem: "manual" });
      app.navigate("mapas");
      abrirMapaCompleto(store, app, m, { editar: true });
      return;
    }
    const txt = await pedirTexto("Cole a estrutura do mapa (um item por linha; indente com espaços/tab ou use - para os sub-itens):", {
      multilinha: true, rotuloOk: "Criar", placeholder: "Tema central\n  Ramo 1\n    sub-ramo\n  Ramo 2",
    });
    if (!txt || !txt.trim()) return;
    const arv = parseOutline(txt);
    if (!arv || !arv.ramos.length) return toast("Não consegui ler a estrutura. Use uma linha por item, com indentação.", "erro");
    const m = store.addMapaMental({ titulo: arv.titulo, arvore: arv, origem: "outline" });
    toast("Mapa mental criado.", "ok");
    app.navigate("mapas");
    abrirMapaCompleto(store, app, m);
    return;
  }
  if (!store.iaDisponivel()) return avisoIA(app, "Gerar mapa mental");
  if (forma === "tema") {
    const tema = await pedirTexto("Sobre o que é o mapa mental?", { placeholder: "Ex.: Controle de constitucionalidade", rotuloOk: "Gerar" });
    if (!tema || !tema.trim()) return;
    return gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeTema(tema));
  }
  if (forma === "topicos") {
    const ids = await escolherTopicos(store.get(), "De quais tópicos?");
    if (!ids || !ids.length) return;
    return gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeTopicos(ids));
  }
  if (forma === "arquivo") {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
      const ehImg = (f.type || "").startsWith("image/");
      if (!ehPdf && !ehImg) return toast("Envie um PDF ou uma imagem.", "erro");
      if (f.size > 14 * 1024 * 1024) return toast("Arquivo muito grande (máx. 14 MB).", "erro");
      const dataB64 = await arquivoParaBase64(f);
      const mimeType = ehPdf ? "application/pdf" : f.type || "image/png";
      const contexto = (f.name || "").replace(/\.[^.]+$/, "");
      gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeArquivo(dataB64, mimeType, { contexto }));
    });
    inp.click();
  }
}

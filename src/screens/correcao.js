// Discursiva: pratique discursiva/redação com IA. Fluxo: a IA GERA uma pergunta
// (de um tópico, material ou tema livre) → você responde → a IA CORRIGE com feedback
// rico (o que deveria constar, o que faltou, o que errou, como melhorar), com busca
// na web opcional. Sem IA, ainda dá métricas estruturais offline.
import { bindActions, toast, header, seloBadge, vazio, confirmar, avisoIA, ligarDropZone, imprimir, botaoImprimir, opcoesImpressao, plural, revelarTexto, comOcupado, md, campoMaterialHTML, ligarCampoMaterial } from "../ui.js";
import { esc, fmtData, urlSegura, aspasDeExibicao } from "../util.js";
import { icone } from "../icones.js";
import { setModo as setModoCrono, setTarget as setTargetCrono, iniciar as iniciarCrono } from "../cronometro.js";
import { NIVEIS_DIFICULDADE, rotuloDificuldade, normalizarDificuldade } from "../niveis.js";
import {
  PADRAO_DISCURSIVA, FORMATOS_DISCURSIVA, LIMITES_LINHAS_DISCURSIVA,
  rotuloFormatoDiscursiva, estimarLinhas, enunciadoDiverge,
  normalizarFormatoDiscursiva, normalizarLimiteLinhas, limparCampoIA,
} from "../discursiva-espelho.js";

const CHAVE_PREFS_DISC = "mentor_disc_prefs_v1";
const lerPrefsDisc = () => {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PREFS_DISC) || "{}") || {};
    return {
      nivel: p.nivel ? normalizarDificuldade(p.nivel) : PADRAO_DISCURSIVA.nivel,
      formato: p.formato ? normalizarFormatoDiscursiva(p.formato) : PADRAO_DISCURSIVA.formato,
      limiteLinhas: p.limiteLinhas != null ? normalizarLimiteLinhas(p.limiteLinhas) : PADRAO_DISCURSIVA.limiteLinhas,
    };
  } catch {
    return { ...PADRAO_DISCURSIVA };
  }
};
const gravarPrefsDisc = (p) => { try { localStorage.setItem(CHAVE_PREFS_DISC, JSON.stringify(p)); } catch {} };

let tipo = "discursiva";
let genFonte = null; // null = automático pelo contexto (ver fonteEfetiva)
const novoRascunho = () => ({
  enun: "", enunOriginal: "", texto: "",
  espelho: null, nivel: null, formato: null, limiteLinhas: 0,
  comMaterial: false, fonteResumo: "", geracao: null,
  espelhoUsuario: "",
});
// Rascunho persistente: tema, resposta e espelho oculto sobrevivem a qualquer app.refresh().
// Limpo após correção bem-sucedida.
let rascunho = novoRascunho();
// Stream ("digitando") do feedback do Mentor só na 1ª pintura por sessão (não re-anima a cada refresh).
let feedbackRevelou = false;
// F74 E0 (§5): o histórico abre com as 10 correções mais recentes; «Ver mais» mostra outras 20 (vale na sessão).
const HIST_INICIAL = 10;
let histMostrar = HIST_INICIAL;

const NOTA_CLS = { boa: "nota-boa", média: "nota-media", baixa: "nota-baixa" };
const ROTULO_TIPO = {
  discursiva: "Discursiva",
  redacao: "Redação",
  "sentenca-civel": "Sentença cível",
  "sentenca-criminal": "Sentença criminal",
};

export default function renderCorrecao(root, app) {
  const { store } = app;
  const st = store.get();
  const iaOn = store.iaDisponivel();
  const contaPalavras = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);
  const ehSentenca = tipo === "sentenca-civel" || tipo === "sentenca-criminal";
  const ehDiscursiva = tipo === "discursiva";
  const prefsDisc = lerPrefsDisc();
  const limiteAtivo = ehDiscursiva ? (rascunho.espelho ? (rascunho.limiteLinhas || 0) : prefsDisc.limiteLinhas) : 0;
  const textoContador = (s) => {
    const p = contaPalavras(s);
    if (ehDiscursiva && limiteAtivo > 0) {
      return `${p} palavras (~${estimarLinhas(p)} / ${limiteAtivo} linhas estimadas)`;
    }
    return `${p} palavras`;
  };
  const infoMateriaisTopico = (topicoId) => {
    // F74 E0 (§5): só a contagem, barata. A limpeza do texto (que levava ~50 ms por apostila na entrada da tela)
    // fica para a hora de gerar, em materiaisDoTopicoParaDiscursiva.
    if (!topicoId || !store.contarMateriaisDoTopico) return "";
    const m = store.contarMateriaisDoTopico(topicoId);
    return m.qtdFontes
      ? `${plural(m.qtdFontes, "material vinculado", "materiais vinculados")} ao tópico (limpeza D5 aplicada antes do envio).`
      : "Sem material local vinculado a este tópico: gera pelo nome do tópico, sem texto de apoio.";
  };
  const faixaEspelhoHTML = () => {
    if (!ehDiscursiva || !rascunho.espelho || !Array.isArray(rascunho.espelho.itens) || !rascunho.espelho.itens.length) return "";
    const nItens = rascunho.espelho.itens.length;
    const partes = [
      `Espelho oculto pronto para a correção (${plural(nItens, "item", "itens")})`,
      rascunho.nivel ? rotuloDificuldade(rascunho.nivel) : "",
      rascunho.formato ? rotuloFormatoDiscursiva(rascunho.formato) : "",
      rascunho.limiteLinhas > 0 ? `até ~${rascunho.limiteLinhas} linhas (estim.)` : "",
      rascunho.comMaterial ? (rascunho.fonteResumo || "com material de apoio") : "sem material de apoio",
      // Onda 4 (A7): o que vai além do material fica identificado, e a conferência jurídica é dita.
      (() => { const n = rascunho.espelho.itens.filter((it) => it.alemDoMaterial).length; return rascunho.comMaterial && n ? `${plural(n, "item", "itens")} além do material (conhecimento geral)` : ""; })(),
      /segunda leitura/.test(rascunho.merito || "") ? rascunho.merito : "",
    ].filter(Boolean);
    const divergiu = enunciadoDiverge(rascunho.enun, rascunho.enunOriginal);
    return `<div class="cor-espelho-faixa${divergiu ? " is-aviso" : ""}" id="cor-espelho-faixa">
      <span class="cor-espelho-resumo">${icone("eye-off")} ${esc(partes.join(" · "))}</span>
      ${divergiu
        ? `<div class="cor-espelho-aviso"><span>Enunciado editado: o espelho original pode não cobrir as alterações.</span> <button type="button" class="lnk" data-action="desvincular-espelho">Desvincular espelho</button></div>`
        : ""}
    </div>`;
  };
  // `genFonte === null` = usuário ainda não escolheu; o app decide pelo contexto. Havendo
  // texto no campo, o padrão é partir DELE (foi o que a pessoa escreveu). Assim que ela
  // escolhe outra origem, a escolha manda e o automático não volta a interferir.
  const temBrief = Boolean(rascunho.enun.trim());
  const fonteEfetiva = genFonte || (temBrief ? "escrito" : "topico");
  const primeiroTopicoId = st.topicos && st.topicos[0] ? st.topicos[0].id : "";

  root.innerHTML = `
    ${header("Escrita", "Discursiva, redação e sentença: com correção no nível de um examinador de banca.", botaoImprimir())}

    <div class="card correcao-form is-protagonista">
      <div class="form-row u-flex-12 u-wrap u-mb-8">
        <label class="inline">Tipo:
          <select id="gen-tipo">
            <option value="discursiva" ${tipo === "discursiva" ? "selected" : ""}>Discursiva</option>
            <option value="redacao" ${tipo === "redacao" ? "selected" : ""}>Redação</option>
            <option value="sentenca-civel" ${tipo === "sentenca-civel" ? "selected" : ""}>Sentença cível</option>
            <option value="sentenca-criminal" ${tipo === "sentenca-criminal" ? "selected" : ""}>Sentença criminal</option>
          </select>
        </label>
        <span class="muted small">${
          ehSentenca
            ? "O enunciado é um <b>caso</b> com as peças do processo. A correção vem por <b>itens esperados</b>, como o espelho da banca."
            : "Escreva o <b>tema</b> e a <b>resposta</b> abaixo. Se preferir, a IA cria o tema para você."
        }</span>
        ${
          ehSentenca
            ? `<button class="btn btn-ghost btn-sm u-ml-auto" data-action="cronometrar-prova" data-tip="Começa o cronômetro com o tempo da prova real (4 h por sentença, no TJSP). Ele fica no relógio flutuante.">${icone("alarm-clock")} Cronometrar 4 h</button>`
            : ""
        }
      </div>

      <div class="cor-tema-head">
        <label for="cor-enun" class="u-m-0">${ehSentenca ? "Caso concreto (peças do processo)" : "Pergunta / tema"}</label>
        <button class="btn btn-ghost btn-sm" data-action="toggle-gen" data-tip="${ehSentenca ? "A IA monta um caso completo, com as peças e as teses a enfrentar." : "A IA cria um tema a partir de um tópico, de um material, de um tema que você digitar ou aleatório."}">${
          // Com texto no campo, o rótulo anuncia que a IA parte DELE — senão a opção
          // "O que eu escrevi acima" ficaria escondida atrás de um botão que promete
          // "criar", palavra que sugere jogar fora o que já está escrito.
          // (02/12/2026, auditorias) a caixa nasce FECHADA: a tela abre limpa, com o campo e
          // um botão; o gerador aparece quando pedido.
          temBrief
            ? `${icone("sparkles")} Gerar a partir do que escrevi`
            : `${icone("sparkles")} ${ehSentenca ? "Criar caso com IA" : "Criar tema com IA"}`
        }</button>
      </div>
      <textarea id="cor-enun" rows="${ehSentenca ? 8 : 3}" placeholder="${ehSentenca ? "Cole aqui o caso da prova (ou peça à IA para criar um)…" : "Escreva aqui o tema/enunciado…"}" class="u-mb-8">${esc(rascunho.enun)}</textarea>
      <div id="cor-espelho-wrap">${faixaEspelhoHTML()}</div>
      <div id="ia-gen-box" class="ia-gen-box" hidden>
        <div class="form-row u-items-end">
          <label>De onde
            <select id="gen-fonte">
              ${
                // Só aparece quando há texto no campo — e aí é o padrão, porque quem
                // escreveu quer partir dali, não de um seletor.
                temBrief
                  ? `<option value="escrito" ${fonteEfetiva === "escrito" ? "selected" : ""}>O que eu escrevi acima</option>`
                  : ""
              }
              <option value="topico" ${fonteEfetiva === "topico" ? "selected" : ""}>Tópico do edital</option>
              <option value="material" ${fonteEfetiva === "material" ? "selected" : ""}>Material</option>
              <option value="livre" ${fonteEfetiva === "livre" ? "selected" : ""}>${ehSentenca ? "Matéria que eu digitar" : "Tema livre"}</option>
              <option value="aleatorio" ${fonteEfetiva === "aleatorio" ? "selected" : ""}>Aleatório</option>
            </select>
          </label>
          <label class="u-grow">${ehSentenca ? "Matéria" : "Assunto"} <span id="gen-alvo-wrap">${alvoControl(fonteEfetiva, st, ehSentenca)}</span></label>
        </div>
        ${ehDiscursiva ? `
        <div class="form-row cor-gen-opcoes u-wrap">
          <label>Nível
            <select id="gen-nivel">
              ${NIVEIS_DIFICULDADE.map((n) => `<option value="${n.v}" ${prefsDisc.nivel === n.v ? "selected" : ""}>${esc(n.rot)}</option>`).join("")}
            </select>
          </label>
          <label>Formato
            <select id="gen-formato">
              ${FORMATOS_DISCURSIVA.map((f) => `<option value="${f.v}" ${prefsDisc.formato === f.v ? "selected" : ""}>${esc(f.rot)}</option>`).join("")}
            </select>
          </label>
          <label>Limite (estim.)
            <select id="gen-linhas">
              ${LIMITES_LINHAS_DISCURSIVA.map((l) => `<option value="${l.v}" ${prefsDisc.limiteLinhas === l.v ? "selected" : ""}>${esc(l.rot)}</option>`).join("")}
            </select>
          </label>
        </div>` : ""}
        <div class="cor-gen-rodape">
          <span class="muted small cor-gen-mat-info" id="cor-gen-mat-info">${fonteEfetiva === "topico" ? esc(infoMateriaisTopico(primeiroTopicoId)) : ""}</span>
          <button class="btn btn-ghost btn-sm cor-gen-btn" data-action="gerar-pergunta">${icone("sparkles")} ${ehSentenca ? "Gerar caso" : "Gerar tema"}</button>
        </div>
      </div>

      ${
        // Frente 66 (D-66f a): o espelho da BANCA que o usuário tiver (oficial ou gabarito), recolhido por padrão.
        // Frente 67 (D-66f b): com IA, a correção é feita por ele, no lugar do espelho gerado.
        ehDiscursiva
          ? `<details class="cor-esp-usuario-campo"${(rascunho.espelhoUsuario || "").trim() ? " open" : ""}>
        <summary>${icone("landmark")} Espelho da banca (opcional)</summary>
        <textarea id="cor-esp-usuario" rows="5" placeholder="Cole aqui o espelho oficial ou o gabarito da banca, se tiver.">${esc(rascunho.espelhoUsuario || "")}</textarea>
        <p class="muted small">Se preenchido, a IA corrige por este espelho, no lugar do espelho gerado. Ela pode interpretá-lo de outro jeito: confira. Fica salvo com a correção.</p>
      </details>`
          : ""
      }
      <label>Sua resposta
        <textarea id="cor-texto" rows="10" placeholder="Escreva aqui a sua resposta...">${esc(rascunho.texto)}</textarea>
      </label>
      ${
        iaOn
          ? `<label class="btn btn-ghost btn-sm btn-file" data-tip-pos="cima-esq" data-tip="Fotografe a resposta escrita à mão: várias folhas de uma vez, ou o PDF exportado do tablet. A Visão transcreve tudo, na ordem, para o campo acima.">${icone("camera")} Foto da resposta (manuscrita)
        <input id="cor-foto" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/*,application/pdf" multiple hidden />
      </label>`
          : ""
      }
      <div class="form-acoes u-wrap">
        <span class="muted" id="cor-contador">${textoContador(rascunho.texto)}</span>
        ${iaOn ? `<label class="inline small" data-tip="A IA pesquisa na web para conferir fatos e atualidade"><input type="checkbox" id="cor-web" /> pesquisar na web</label>` : ""}
        <span class="spacer"></span>
        <button class="btn btn-ia" data-action="corrigir">${icone("sparkles")} Corrigir resposta</button>
      </div>
      <p class="muted small">${
        iaOn
          ? `IA conectada: <span data-tip="Avalia atendimento ao comando, conteúdo e base legal, estrutura, linguagem e nota: com o que faltou e como melhorar.">correção de <b>mérito</b>, no nível de um examinador.</span>`
          : `${seloBadge("amarelo")} Sem IA: só métricas estruturais offline. Conecte uma IA em Configurações para gerar temas e ter a correção de mérito.`
      }</p>
    </div>

    <div class="historico-correcoes">
      <div class="plano-h"><h2>Seu histórico</h2>${st.redacoes.length ? `<span class="cnt">${st.redacoes.length}</span>` : ""}<span class="sp"></span></div>
      ${
        st.redacoes.length
          ? (() => {
              const todas = [...st.redacoes].reverse();
              const resto = todas.length - histMostrar;
              return todas.slice(0, histMostrar).map((r) => correcaoHTML(r)).join("")
                + (resto > 0 ? `<div class="cor-hist-mais"><button class="btn btn-ghost btn-sm" data-action="cor-ver-mais">${icone("chevron-down")} Ver mais (${resto})</button></div>` : "");
            })()
          : vazio(
              ehSentenca
                ? "Sua primeira sentença\nEscreva e receba a correção por itens esperados, como no espelho da banca."
                : "Sua primeira redação\nEscreva e peça a correção no nível de um examinador.",
              // CTA: dispara a MESMA ação do gerador ("gerar-pergunta" lê #gen-fonte/#gen-alvo,
              // que existem no formulário acima mesmo com o box fechado) e preenche o tema.
              `<button class="btn btn-ia" data-action="gerar-pergunta">${icone("sparkles")} ${ehSentenca ? "Criar caso com IA" : "Criar tema com IA"}</button>`,
              icone("square-pen")
            )
      }
    </div>`;

  const textoEl = root.querySelector("#cor-texto");
  const enunEl = root.querySelector("#cor-enun");
  const contador = root.querySelector("#cor-contador");
  const espWrap = root.querySelector("#cor-espelho-wrap");
  const atualizarFaixaEspelho = () => { if (espWrap) espWrap.innerHTML = faixaEspelhoHTML(); };
  // Atribuição direta (sem debounce): cada tecla atualiza o rascunho de módulo.
  textoEl.addEventListener("input", () => {
    rascunho.texto = textoEl.value;
    contador.textContent = textoContador(textoEl.value);
  });
  root.querySelector("#cor-esp-usuario")?.addEventListener("input", (e) => { rascunho.espelhoUsuario = e.target.value; });
  enunEl.addEventListener("input", () => {
    rascunho.enun = enunEl.value;
    const tem = Boolean(enunEl.value.trim());
    const selF = root.querySelector("#gen-fonte");
    if (selF) {
      const optEsc = selF.querySelector('option[value="escrito"]');
      if (tem && !optEsc) {
        const o = document.createElement("option");
        o.value = "escrito";
        o.textContent = "O que eu escrevi acima";
        selF.insertBefore(o, selF.firstChild);
      } else if (!tem && optEsc) {
        optEsc.remove();
      }
    }
    if (!tem && rascunho.espelho) {
      rascunho.espelho = null;
      rascunho.enunOriginal = "";
      rascunho.geracao = null;
    }
    atualizarFaixaEspelho();
  });
  const atualizarInfoTopico = () => {
    const infoEl = root.querySelector("#cor-gen-mat-info");
    if (!infoEl) return;
    const f = root.querySelector("#gen-fonte")?.value;
    const a = root.querySelector("#gen-alvo")?.value;
    infoEl.textContent = f === "topico" ? infoMateriaisTopico(a) : "";
  };
  const ligarAlvoTopico = () => {
    const alvoEl = root.querySelector("#gen-alvo");
    if (alvoEl && alvoEl.tagName === "SELECT") alvoEl.addEventListener("change", atualizarInfoTopico);
  };
  ligarAlvoTopico();
  for (const idSel of ["#gen-nivel", "#gen-formato", "#gen-linhas"]) {
    const sel = root.querySelector(idSel);
    if (sel) sel.addEventListener("change", () => {
      const novo = {
        nivel: root.querySelector("#gen-nivel")?.value || PADRAO_DISCURSIVA.nivel,
        formato: root.querySelector("#gen-formato")?.value || PADRAO_DISCURSIVA.formato,
        limiteLinhas: Number(root.querySelector("#gen-linhas")?.value ?? PADRAO_DISCURSIVA.limiteLinhas),
      };
      gravarPrefsDisc(novo);
      if (!rascunho.espelho) {
        const p = contaPalavras(textoEl.value);
        contador.textContent = ehDiscursiva && novo.limiteLinhas > 0
          ? `${p} palavras (~${estimarLinhas(p)} / ${novo.limiteLinhas} linhas estimadas)`
          : `${p} palavras`;
      }
    });
  }
  const fotoEl = root.querySelector("#cor-foto");
  if (fotoEl) {
    ligarDropZone(fotoEl, { zona: root.querySelector(".correcao-form") });
    // Uma sentença manuscrita tem VÁRIAS folhas, e o iPad exporta as anotações como um PDF só.
    // Por isso aqui entram N imagens e/ou um PDF; cada folha vira uma requisição da Visão e o
    // texto é emendado NA ORDEM das folhas, no fim do que já está escrito.
    fotoEl.addEventListener("change", async (e) => {
      const arquivos = [...(e.target.files || [])];
      if (!arquivos.length) return;
      const lerDataUrl = (f) =>
        new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = rej;
          r.readAsDataURL(f);
        });
      try {
        // PDF (ex.: anotação do iPad exportada) vira uma imagem por página, na ordem.
        const folhas = [];
        for (const f of arquivos) {
          if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
            const { extrairPdfPaginas, rasterizarPaginas } = await import("../pdf.js");
            const { numPaginas } = await extrairPdfPaginas(f);
            const imgs = await rasterizarPaginas(f, Array.from({ length: numPaginas }, (_, i) => i + 1), 2);
            folhas.push(...imgs.map((i) => i.dataUrl));
          } else {
            folhas.push(await lerDataUrl(f));
          }
        }
        const partes = [];
        await comOcupado(async () => {
          for (let i = 0; i < folhas.length; i++) {
            toast(folhas.length > 1 ? `Transcrevendo folha ${i + 1} de ${folhas.length}…` : "Transcrevendo a foto com Visão…");
            partes.push(await store.transcreverFoto(folhas[i], "manuscrito"));
          }
        });
        const transc = partes.filter((p) => String(p || "").trim()).join("\n\n");
        if (!transc) return toast("Não consegui ler nada nessas folhas. Tente fotos mais nítidas ou digite o texto.", "erro");
        const atual = textoEl.value.trim();
        textoEl.value = atual ? atual + "\n\n" + transc : transc;
        textoEl.dispatchEvent(new Event("input"));
        toast(`${plural(folhas.length, "folha transcrita", "folhas transcritas")}. Confira e ajuste antes de corrigir.`, "ok");
      } catch (err) {
        toast("Não consegui ler a foto. Tente uma imagem mais nítida ou digite o texto.", "erro");
      } finally {
        e.target.value = "";
      }
    });
  }
  // Trocar o tipo REDESENHA a tela: sentença muda rótulo, altura do enunciado, texto de
  // apoio e ganha o cronômetro de 4 h. O rascunho é gravado a cada tecla (l. 113-119),
  // então o refresh não perde o que está escrito.
  root.querySelector("#gen-tipo").addEventListener("change", (e) => {
    tipo = e.target.value;
    app.refresh();
  });
  root.querySelector("#gen-fonte").addEventListener("change", (e) => {
    genFonte = e.target.value; // escolha explícita: o automático para de interferir
    root.querySelector("#gen-alvo-wrap").innerHTML = alvoControl(genFonte, st, ehSentenca);
    ligarCampoMaterial(root, st, { id: "gen-alvo", msg: "Gerar a partir de qual material?", incluirVazio: false });
    ligarAlvoTopico();
    atualizarInfoTopico();
  });
  ligarCampoMaterial(root, st, { id: "gen-alvo", msg: "Gerar a partir de qual material?", incluirVazio: false });

  // Stream do feedback mais recente (o "digitando" do Mentor) na 1ª pintura por sessão:
  // revela o texto puro e, ao fim, restaura o HTML formatado (negrito/quebras). Respeita
  // reduced-motion (ativarCountUp/revelarTexto já cuidam disso).
  if (!feedbackRevelou) {
    // Frente 66: só o cartão MAIS RECENTE anima; se ele vier com o espelho estruturado (sem texto corrido),
    // nada anima (antes o seletor pegaria o texto de um cartão mais antigo).
    const recente = root.querySelector(".correcao-item");
    const fbEl = recente && recente.querySelector(".cor-feedback-txt");
    if (fbEl) {
      const html = fbEl.innerHTML;
      revelarTexto(fbEl, fbEl.textContent, { cps: 40, aoFim: () => { fbEl.innerHTML = html; } });
      feedbackRevelou = true;
    }
  }

  bindActions(root, {
    // Modo comparativo: alterna sua resposta × correção da IA lado a lado (sem re-render).
    "cor-comparar": (el) => {
      const item = el.closest(".correcao-item");
      if (!item) return;
      // Frente 66: no modo comparar, «Sua resposta» aparece ao lado da correção (.cor-resposta-lado).
      item.classList.toggle("modo-comparar");
    },
    imprimir: async () => {
      if (!st.redacoes.length) return toast("Nenhuma correção para imprimir.", "erro");
      const op = await opcoesImpressao("Imprimir discursivas/redações", [
        { key: "texto", label: "Texto da resposta", opcoes: [{ v: "com", rot: "Com o texto da resposta" }, { v: "sem", rot: "Sem o texto (só tema, nota e correção)" }], def: "com" },
      ]);
      if (!op) return;
      imprimir("Escrita: Mentor Concurso", printRedacoes(st, op.texto === "com"));
    },
    "toggle-gen": (el) => {
      const box = root.querySelector("#ia-gen-box");
      const oculto = box.hasAttribute("hidden");
      if (oculto) box.removeAttribute("hidden");
      else box.setAttribute("hidden", "");
      // innerHTML preserva o ícone (textContent apagava o sparkles ao alternar).
      el.innerHTML = oculto
        ? `${icone("x")} Fechar gerador`
        : temBrief
        ? `${icone("sparkles")} Gerar a partir do que escrevi`
        : `${icone("sparkles")} ${ehSentenca ? "Criar caso com IA" : "Criar tema com IA"}`;
    },
    // Cronômetro no tempo da prova real: 4 h por sentença (TJSP). Reusa o relógio
    // flutuante que já existe — nada de um segundo cronômetro dentro da tela.
    // Import ESTÁTICO (topo do arquivo), não dinâmico: `await import()` em dev cria uma
    // SEGUNDA instância do módulo (o HMR do Vite anexa ?t= à URL), e o estado do
    // cronômetro é de módulo — o alvo era gravado numa instância e lido de outra.
    "cronometrar-prova": () => {
      setModoCrono("regressivo");
      setTargetCrono(4 * 60 * 60);
      iniciarCrono();
      toast("Cronômetro em 4 h: o tempo real de uma sentença no TJSP.");
    },
    "desvincular-espelho": () => {
      rascunho.espelho = null;
      rascunho.enunOriginal = "";
      rascunho.geracao = null;
      atualizarFaixaEspelho();
      toast("Espelho desvinculado. A correção avaliará apenas o enunciado atual.");
    },
    "gerar-pergunta": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, ehSentenca ? "Gerar caso de sentença" : "Gerar pergunta discursiva");
      // A caixa nasce ABERTA com o campo vazio (é quando se gera). Se o usuário chegou
      // aqui pelo CTA do estado vazio com a caixa fechada, abre antes de gerar — gerar
      // com um seletor que ninguém viu é o que fazia a coisa parecer sorteio.
      const box = root.querySelector("#ia-gen-box");
      if (box && box.hasAttribute("hidden")) {
        box.removeAttribute("hidden");
        const bt = root.querySelector('[data-action="toggle-gen"]');
        if (bt) bt.innerHTML = `${icone("x")} Fechar gerador`;
        box.scrollIntoView({ block: "nearest" });
        return toast("Escolha de onde vem o tema e toque em gerar.");
      }
      const fonte = root.querySelector("#gen-fonte").value;
      const alvoEl = root.querySelector("#gen-alvo");
      let alvo = alvoEl && alvoEl.value !== undefined ? alvoEl.value : "";
      // "O que eu escrevi acima": o próprio campo é o briefing.
      if (fonte === "escrito") alvo = root.querySelector("#cor-enun").value.trim();
      if ((fonte === "topico" || fonte === "material") && !alvo) return toast("Escolha o assunto.", "erro");
      if (fonte === "livre" && !alvo.trim())
        return toast(ehSentenca ? "Digite a matéria do caso." : "Digite um tema livre.", "erro");
      if (fonte === "escrito" && !alvo) return toast("Escreva uma instrução no campo acima.", "erro");
      const nivel = ehDiscursiva ? (root.querySelector("#gen-nivel")?.value || PADRAO_DISCURSIVA.nivel) : undefined;
      const formato = ehDiscursiva ? (root.querySelector("#gen-formato")?.value || PADRAO_DISCURSIVA.formato) : undefined;
      const limiteLinhas = ehDiscursiva ? Number(root.querySelector("#gen-linhas")?.value ?? PADRAO_DISCURSIVA.limiteLinhas) : undefined;
      if (ehDiscursiva) gravarPrefsDisc({ nivel, formato, limiteLinhas });

      const res = await comOcupado(() => store.gerarPerguntaDiscursiva({ fonte, alvo, tipo, nivel, formato, limiteLinhas }), {
        botao: el,
        msg: ehSentenca ? "Montando o caso com a IA…" : ehDiscursiva ? "Gerando discursiva e espelho oculto…" : "Gerando tema com a IA…",
      });
      if (res == null) return;
      const enun = typeof res === "string" ? res : res.enunciado;
      if (!enun) return;
      root.querySelector("#cor-enun").value = enun;
      rascunho.enun = enun;
      rascunho.enunOriginal = enun;
      rascunho.espelho = typeof res === "object" ? (res.espelho || null) : null;
      rascunho.nivel = typeof res === "object" ? (res.nivel || null) : null;
      rascunho.formato = typeof res === "object" ? (res.formato || null) : null;
      rascunho.limiteLinhas = typeof res === "object" ? (res.limiteLinhas || 0) : 0;
      rascunho.comMaterial = typeof res === "object" ? Boolean(res.comMaterial) : false;
      rascunho.fonteResumo = typeof res === "object" ? (res.fonteResumo || "") : "";
      rascunho.geracao = typeof res === "object" ? (res.geracao || null) : null;
      rascunho.merito = typeof res === "object" && res.checagem ? res.checagem.merito || "" : "";
      atualizarFaixaEspelho();
      contador.textContent = textoContador(textoEl.value);
      textoEl.focus();
      toast(
        ehSentenca
          ? "Caso montado. Agora escreva a sentença."
          : rascunho.espelho
          ? "Discursiva gerada com espelho oculto. Agora escreva sua resposta."
          : "Pergunta gerada. Agora escreva sua resposta."
      );
    },
    corrigir: async (el) => {
      const texto = textoEl.value.trim();
      const enun = root.querySelector("#cor-enun").value;
      if (texto.split(/\s+/).filter(Boolean).length < 10) return toast("Escreva uma resposta com ao menos 10 palavras.", "erro");
      let espelhoParaCorrecao = ehDiscursiva ? rascunho.espelho : null;
      if (espelhoParaCorrecao && enunciadoDiverge(enun, rascunho.enunOriginal)) {
        const usar = await confirmar(
          "O enunciado foi editado após a geração. Deseja corrigir usando o espelho original mesmo assim? Para corrigir sem o espelho anterior, cancele e toque em Desvincular espelho.",
          { perigo: false, ok: "Usar espelho original" }
        );
        if (!usar) return;
      }
      // Nova correção disparada → o "digitando" do feedback volta a rodar na próxima pintura
      // (o guard é por correção, não por sessão do app).
      feedbackRevelou = false;
      const web = root.querySelector("#cor-web")?.checked || false;
      const r = await comOcupado(
        () => store.corrigirRedacao({
          tipo, enunciado: enun, texto, web,
          espelhoPrevio: espelhoParaCorrecao,
          nivel: espelhoParaCorrecao ? rascunho.nivel : null,
          formato: espelhoParaCorrecao ? rascunho.formato : null,
          limiteLinhas: espelhoParaCorrecao ? rascunho.limiteLinhas : 0,
          geracao: espelhoParaCorrecao ? rascunho.geracao : null,
          espelhoUsuario: ehDiscursiva ? rascunho.espelhoUsuario : "",
        }),
        { botao: el, msg: store.iaDisponivel() ? (web ? "Corrigindo com IA + busca web…" : "Corrigindo com a IA…") : "Analisando estrutura (offline)…" }
      );
      if (r === null) return;
      // Correção bem-sucedida → o rascunho cumpriu o papel; limpa e re-pinta os campos vazios.
      rascunho = novoRascunho();
      app.refresh();
      toast("Resposta corrigida. Veja a análise abaixo.");
    },
    "cor-flashcard": (el) => {
      const r = store.get().redacoes.find((x) => x.id === el.getAttribute("data-id"));
      if (!r || !r.enunciado.trim()) return toast("Esta correção não tem pergunta para virar flashcard.", "erro");
      const fb = r.correcao.feedbackIA && r.correcao.feedbackIA.texto;
      const verso = fb || "Sua resposta: " + (r.texto || "").slice(0, 500);
      store.addFlashcard({ frente: r.enunciado, verso, selo: "amarelo", fonte: { tipo: "discursiva", titulo: "Discursiva (IA)" } });
      toast("Flashcard criado (veja em Flashcards). Edite o verso se quiser.");
    },
    "cor-erro": (el) => {
      const r = store.get().redacoes.find((x) => x.id === el.getAttribute("data-id"));
      if (!r) return;
      const fb = (r.correcao.feedbackIA && r.correcao.feedbackIA.texto) || "";
      store.addErroManual({
        descricao: `[Discursiva] ${r.enunciado || "tema livre"}`,
        correto: "",
        suaResposta: (r.texto || "").slice(0, 600),
        comentario: fb,
        motivoErro: null,
        topicoId: null,
        disciplinaId: null,
      });
      toast("Registrado no Caderno de Erros.");
    },
    "cor-ver-mais": () => { histMostrar += 20; app.refresh(); },
    "del-cor": async (el) => {
      if (await confirmar("Excluir esta correção?")) {
        store.removerRedacao(el.getAttribute("data-id"));
        toast("Correção excluída.");
      }
    },
  });
}

// Controle de "assunto" conforme a fonte: select de tópicos/materiais, ou texto livre.
function alvoControl(fonte, st, ehSentenca = false) {
  // ALEATÓRIO é escolha, não acidente: sem campo de assunto, e a própria opção diz o
  // que vai acontecer. Antes o aleatório era o efeito de um seletor escondido com o
  // primeiro item da lista — parecia sorteio e não era.
  if (fonte === "aleatorio") {
    const nT = st.topicos.length;
    const nD = st.documentos.length;
    const onde = nT || nD ? `entre ${plural(nT, "tópico", "tópicos")} e ${plural(nD, "material", "materiais")}` : "sem edital nem material: a IA escolhe livremente";
    return `<span class="muted small" id="gen-alvo-vazio" data-tip="Sorteio uniforme: todo tópico e todo material têm a mesma chance. Sem peso por relevância ou por lacuna.">Sorteia ${onde}.</span>`;
  }
  // "O que eu escrevi acima": o campo do enunciado vira o BRIEFING. Antes, escrever ali
  // e mandar gerar jogava fora o que você tinha escrito — o gerador nunca lia o campo.
  if (fonte === "escrito") {
    return `<span class="muted small" id="gen-alvo-vazio">Usa o texto do campo acima como instrução.</span>`;
  }
  if (fonte === "material") {
    if (!(st.documentos || []).length) return `<select id="gen-alvo"><option value="">(importe um material primeiro)</option></select>`;
    return campoMaterialHTML(st, { id: "gen-alvo", vazio: "escolher material", incluirVazio: false });
  }
  if (fonte === "topico") {
    const ops = st.topicos
      .map((t) => {
        const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
        return `<option value="${t.id}">${esc((d ? d.nome + " · " : "") + t.nome)}</option>`;
      })
      .join("");
    return `<select id="gen-alvo">${ops || `<option value="">(cadastre o edital primeiro)</option>`}</select>`;
  }
  // Em sentença, "matéria livre" é o caminho natural: digitar "usucapião" ou "tráfico de
  // drogas" é mais direto que caçar na lista do edital — e evita o absurdo de gerar uma
  // sentença cível a partir de "Português · Concordância verbal".
  return `<input id="gen-alvo" type="text" placeholder="${
    ehSentenca ? "Ex.: usucapião, locação, tráfico de drogas" : "Ex.: princípio da insignificância"
  }" />`;
}

function printRedacoes(st, comTexto = true) {
  if (!st.redacoes.length) return "<p>Nenhuma correção.</p>";
  return [...st.redacoes]
    .reverse()
    .map((r) => {
      const c = r.correcao;
      const fb = (c.feedbackIA && c.feedbackIA.texto) || c.comentarioIA || "";
      const nota = c.nota != null && c.nota !== "" ? ` · Nota: ${esc(String(c.nota))}` : "";
      return `<div class="print-item">
        <div class="print-meta">${ROTULO_TIPO[r.tipo] || "Discursiva"} · ${fmtData(r.data)} · ${c.palavras} palavras${nota}${c.itensPct != null ? ` · ${c.itensPct}% dos itens esperados` : ""}</div>
        ${r.enunciado ? `<div><b>Tema:</b> ${esc(r.enunciado)}</div>` : ""}
        ${comTexto && r.texto ? `<div style="margin-top:4px"><b>Resposta:</b> ${esc(r.texto)}</div>` : ""}
        ${r.espelhoUsuario ? `<div style="margin-top:4px;white-space:pre-wrap"><b>Espelho da banca:</b> ${esc(aspasDeExibicao(r.espelhoUsuario))}</div>` : ""}
        ${fb ? `<div style="margin-top:4px;white-space:pre-line"><b>Correção:</b> ${esc(aspasDeExibicao(limparCampoIA(fb)))}</div>` : ""}
      </div>`;
    })
    .join("");
}

// Frente 66 (D-66a): cartão do resultado com hierarquia editorial, na ordem aprovada:
//   (a) cabeçalho (etiquetas, data, Comparar, ⋯) + enunciado + PLACAR (nota/veredito e % dos itens);
//   (b) «Análise automática do texto» = os critérios OFFLINE de ia.corrigirTexto, à vista e rotulados heurística;
//   (c) «Correção do Mentor»: com o espelho estruturado (correcao.espelho), item a item com selo de situação,
//       arquitetura/linguagem (ou eixos/base legal na sentença), pontos fortes e como melhorar; sem ele (texto
//       livre, busca na web, correção antiga), o texto em markdown numa área limpa (sem blockquote);
//   (d) rodapé: «Sua resposta», «Espelho esperado», «Espelho da banca» (D-66f, se o usuário colou) e as métricas.
// As citações «x» aparecem como “x” (aspasDeExibicao); o texto salvo não muda.
const SITUACAO = { ENFRENTADO: ["ok", "Enfrentado"], PARCIAL: ["parcial", "Parcial"], AUSENTE: ["falta", "Ausente"], EQUIVOCADO: ["falta", "Equivocado"] };
const VEREDITO_CLS = { excelente: "ok", bom: "ok", regular: "parcial", insuficiente: "falta" };
const ax = (s) => esc(aspasDeExibicao(s));
// P-67c: campo do JSON da correção limpo (título repetido, **, \\n literal); uma linha por quebra.
const axCampo = (s) => limparCampoIA(s).split("\n").map(ax).join("<br>");

function espelhoEstruturadoHTML(e) {
  const lista = (arr, ico) => `<ul class="cor-lista">${arr.map((x) => `<li>${icone(ico)}<span>${ax(x)}</span></li>`).join("")}</ul>`;
  const itens = (e.itens || []).map((it) => {
    const [k, rot] = SITUACAO[String(it.situacao || "").toUpperCase()] || ["parcial", it.situacao || "—"];
    return `<li><span class="cor-sit cor-sit-${k}">${esc(rot)}</span><div><b>${ax(it.titulo || "")}</b>${it.observacao ? `<p>${ax(it.observacao)}</p>` : ""}</div></li>`;
  }).join("");
  const duas = (blocos) => { const b = blocos.filter(Boolean); return b.length ? `<div class="cor-duas">${b.join("")}</div>` : ""; };
  // Sentença: eixos (Estrutura…) e base legal; discursiva: meso e microestrutura.
  const eixos = Array.isArray(e.eixos) && e.eixos.length
    ? `<div><h4>Estrutura da sentença</h4><ul class="cor-lista cor-lista-simples">${e.eixos.map((x) => `<li><span><b>${ax(x.nome)}:</b> ${ax(x.situacao)}${x.observacao ? `. ${ax(x.observacao)}` : ""}</span></li>`).join("")}</ul></div>` : "";
  const base = Array.isArray(e.baseLegal) && e.baseLegal.length
    ? `<div><h4>Base legal</h4><ul class="cor-lista cor-lista-simples">${e.baseLegal.map((b) => `<li><span><b>${ax(b.dispositivo)}:</b> ${ax(b.veredito)}${b.observacao ? `. ${ax(b.observacao)}` : ""}</span></li>`).join("")}</ul></div>` : "";
  return `
    <ol class="cor-itens">${itens}</ol>
    ${duas([e.mesoestrutura ? `<div><h4>Arquitetura do texto</h4><p>${axCampo(e.mesoestrutura)}</p></div>` : "", e.microestrutura ? `<div><h4>Linguagem</h4><p>${axCampo(e.microestrutura)}</p></div>` : "", eixos, base])}
    ${duas([Array.isArray(e.pontosFortes) && e.pontosFortes.length ? `<div><h4>Pontos fortes</h4>${lista(e.pontosFortes, "circle-check")}</div>` : "", Array.isArray(e.comoMelhorar) && e.comoMelhorar.length ? `<div><h4>${e.eixos ? "O que faria diferença" : "Como melhorar"}</h4>${lista(e.comoMelhorar, "arrow-right")}</div>` : ""])}
    ${e.memoriaCalculo ? `<p class="cor-memoria">Cálculo da nota: ${axCampo(e.memoriaCalculo)}</p>` : ""}`;
}

function correcaoHTML(r) {
  // A correção pode faltar ou vir pela metade: redação salva por uma versão antiga,
  // importada de outro aparelho, ou cuja correção foi interrompida no meio. Sem estas
  // guardas, um único campo ausente derruba a TELA INTEIRA (e não só aquele cartão).
  const c = r.correcao || {};
  const criterios = Array.isArray(c.criterios) ? c.criterios : [];
  const temMetricas = [c.palavras, c.paragrafos, c.frases].some((n) => typeof n === "number");
  const fb = c.feedbackIA;
  const fontes =
    fb && fb.fontesWeb && fb.fontesWeb.length
      ? `<div class="chat-web-fontes"><b class="muted small">${icone("globe")} Fontes da web:</b>${fb.fontesWeb
          .slice(0, 6)
          .map((f) => `<a href="${esc(urlSegura(f.uri) || "#")}" target="_blank" rel="noopener">${esc(f.titulo)}</a>`)
          .join("")}</div>`
      : "";
  const fbTxt = fb && fb.texto ? fb.texto : c.comentarioIA;
  const esp = c.espelho && Array.isArray(c.espelho.itens) && c.espelho.itens.length ? c.espelho : null;
  const nota = esp && esp.nota != null && esp.nota !== "" && !isNaN(Number(esp.nota)) ? String(esp.nota).replace(".", ",") : null;
  const veredito = esp && esp.veredito ? String(esp.veredito) : "";
  const placar = nota != null || c.itensPct != null
    ? `<div class="cor-placar">
        ${nota != null ? `<div class="cor-kpi cor-kpi-nota"><small>Nota</small><div><b>${esc(nota)}</b><span class="cor-de">/10</span>${veredito ? `<span class="cor-veredito cor-sit-${VEREDITO_CLS[veredito.toLowerCase()] || "parcial"}">${esc(veredito)}</span>` : ""}</div></div>` : ""}
        ${c.itensPct != null ? `<div class="cor-kpi cor-kpi-itens" data-tip="Dos itens que o espelho cobraria neste caso, você enfrentou ${c.itensPct}% (PARCIAL conta meio)."><small>Itens do espelho</small><div><b>${c.itensPct}%</b><span class="cor-de">enfrentados</span></div><span class="cor-barra"><i style="width:${Math.max(0, Math.min(100, c.itensPct))}%"></i></span></div>` : ""}
      </div>`
    : "";
  const analise = criterios.length
    ? `<div class="cor-bloco-tit">Análise automática do texto <span class="cor-heur" data-tip="Contagem feita pelo próprio app, sem IA: estrutura, conectivos, frases longas e repetições.">heurística</span></div>
      <div class="cor-criterios">${criterios.map((cr) => `
        <div class="criterio">
          <div class="criterio-top"><span class="criterio-nome">${esc(cr.criterio)}</span><span class="criterio-nota ${NOTA_CLS[cr.nota] || ""}">${esc(cr.nota)}</span></div>
          <div class="criterio-obs">${esc(cr.obs)}</div>
        </div>`).join("")}
      </div>`
    : "";
  // A frase de c.nota diz COMO a correção foi feita (IA, IA + web, só offline, falha da IA): fica à vista.
  // Dentro da «Correção do Mentor» (que já diz «confira») vai só a frase; sozinho, com o selo.
  const aviso = c.nota ? `<span class="cor-nota-tag">${fbTxt ? "" : `${seloBadge(c.selo)} `}${esc(c.nota)}</span>` : "";
  const correcao = fbTxt
    ? `<section class="cor-mentor">
        <div class="cor-mentor-tit"><span class="orb orb-sm" aria-hidden="true"></span>Correção do Mentor<span class="cor-confira" data-tip="Correção feita pela IA, no nível de um examinador. Confira.">confira</span></div>
        ${esp ? espelhoEstruturadoHTML(esp) : `<div class="cor-feedback-txt">${md(aspasDeExibicao(fbTxt))}</div>`}
        ${fontes}
        ${aviso ? `<div class="cor-aviso">${aviso}</div>` : ""}
      </section>`
    : aviso ? `<div class="cor-aviso cor-aviso-so">${aviso}</div>` : "";
  const ep = r.espelhoPrevio && Array.isArray(r.espelhoPrevio.itens) && r.espelhoPrevio.itens.length ? r.espelhoPrevio : null;
  const eu = typeof r.espelhoUsuario === "string" && r.espelhoUsuario.trim() ? r.espelhoUsuario : "";
  return `
    <div class="card correcao-item">
      <div class="cor-head">
        <span class="mini-tag">${ROTULO_TIPO[r.tipo] || "Discursiva"}</span>
        ${r.nivel ? `<span class="mini-tag">${esc(rotuloDificuldade(r.nivel))}</span>` : ""}
        ${r.formato ? `<span class="mini-tag">${esc(rotuloFormatoDiscursiva(r.formato))}</span>` : ""}
        ${r.limiteLinhas > 0 ? `<span class="mini-tag">~${r.limiteLinhas} linhas</span>` : ""}
        ${c.espelhoBase === "banca" ? `<span class="mini-tag cor-tag-banca" data-tip="A IA corrigiu pelo espelho da banca que você colou (no lugar do espelho gerado).">${icone("landmark")} Corrigida pelo espelho da banca</span>` : ""}
        <span class="spacer"></span>
        <span class="muted small">${fmtData(r.data)}</span>
        ${r.texto && fbTxt ? `<button class="lnk cor-comparar-btn" data-action="cor-comparar" data-tip-pos="cima-dir" data-tip="Ver sua resposta e a correção lado a lado (toque de novo para voltar).">${icone("arrow-left-right")} Comparar</button>` : ""}
        <details class="doc-mais">
          <summary data-tip-pos="cima-dir" data-tip="Mais ações">${icone("ellipsis")}</summary>
          <div class="doc-mais-pop">
            <button class="lnk" data-action="cor-erro" data-id="${r.id}"><span class="menu-ico">${icone("flag")}</span> Caderno de Erros</button>
            <div class="menu-sep"></div>
            <button class="lnk menu-item-danger" data-action="del-cor" data-id="${r.id}"><span class="menu-ico">${icone("x")}</span> Excluir</button>
          </div>
        </details>
      </div>
      ${r.enunciado ? `<div class="cor-enun-txt">${esc(r.enunciado)}</div>` : ""}
      ${placar}
      ${analise}
      <div class="cor-corpo">
        ${r.texto && fbTxt ? `<div class="cor-resposta-lado"><h4>Sua resposta</h4><div class="cor-resposta-txt">${esc(r.texto)}</div></div>` : ""}
        ${correcao}
      </div>
      ${r.texto || ep || eu || temMetricas ? `<div class="cor-rodape">
        ${r.texto ? `<details class="cor-resposta cor-det"><summary>${icone("file-text")} Sua resposta</summary><div class="cor-resposta-txt">${esc(r.texto)}</div></details>` : ""}
        ${ep ? `<details class="cor-espelho cor-det">
            <summary>${icone("list-checks")} Espelho esperado (${plural(ep.itens.length, "item", "itens")})</summary>
            <div class="cor-espelho-corpo">
              <ol class="cor-espelho-lista">
                ${ep.itens.map((it) => `<li><b>${esc(it.titulo || "")}:</b> ${esc(it.esperado || "")}${it.trecho ? `<div class="muted small cor-espelho-trecho">Trecho de apoio: “${esc(it.trecho)}”</div>` : ""}</li>`).join("")}
              </ol>
              ${Array.isArray(ep.criteriosGerais) && ep.criteriosGerais.length ? `<p class="small"><b>Critérios gerais:</b> ${esc(ep.criteriosGerais.join("; "))}</p>` : ""}
              ${ep.observacoes ? `<p class="small"><b>Observações:</b> ${esc(ep.observacoes)}</p>` : ""}
              <p class="muted small">Checagem automática estrutural/lexical: não substitui conferência jurídica do mérito.</p>
            </div>
          </details>` : ""}
        ${eu ? `<details class="cor-esp-banca cor-det"><summary>${icone("landmark")} Espelho da banca</summary><div class="cor-resposta-txt">${ax(eu)}</div></details>` : ""}
        ${temMetricas ? `<span class="cor-metricas">${plural(c.palavras || 0, "palavra", "palavras")} · ${plural(c.paragrafos || 0, "parágrafo", "parágrafos")} · ${plural(c.frases || 0, "frase", "frases")}</span>` : ""}
      </div>` : ""}
    </div>`;
}

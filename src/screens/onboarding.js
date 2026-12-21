// Onboarding (assistente curto, 3 etapas): concurso → prova/ritmo (opcional) →
// Mentor IA (opcional). Conclui abrindo direto no Edital. Tudo é editável depois
// em Configurações — só o concurso é obrigatório; o núcleo funciona offline.
import { bindActions, toast, confirmar, abrirAjudaSenha } from "../ui.js";
import { esc, todayISO, daysBetween, msgErro, chaveRecusada } from "../util.js";
import { restaurarDaNuvem, suportaSyncNuvem } from "../sync-nuvem.js";
import { icone } from "../icones.js";
import { testarConexao, iaDisponivel } from "../ia-provider.js";
import { abrirLinkExterno } from "../abrir-link.js";
import { AREAS, resumoArea } from "../areas.js";
import { arquivoParaBase64 } from "../pdf.js";

let passo = 1; // 1..4 | "montando" | "pronto"
// Onda 6 (A16): «Pular para o fim» passa pela IA antes (o Mentor é IA); daí volta ao fim, sem metas.
let iaDepoisFim = false;
// Concurso ADICIONAL: o roteador decide pelo isOnboarded(), que usa meta.onboarded — e esse
// é global. Sem esta marca, gravar o concurso do perfil novo já fazia o app considerar tudo
// pronto e sair do fluxo, pulando "prova e ritmo" e "montar plano".
let fluxoNovoConcurso = false;
// Primeiro uso: quem JÁ TEM conta não precisa responder nada sobre concurso, prova, tema ou
// IA — isso tudo vem do cofre. Então o app pergunta antes de qual caso se trata, em vez de
// mandar todo mundo pelo formulário e deixar "restaurar" como um link no fim.
let caminho = null; // null = ainda não escolheu | "novo" | "entrar"
export function iniciarFluxoNovoConcurso() { passo = 1; fluxoNovoConcurso = true; }
export function onboardingEmCurso() { return fluxoNovoConcurso; }
function encerrarFluxoNovoConcurso() { fluxoNovoConcurso = false; }
let temaOb = null; // tema escolhido no onboarding (persistido ao avançar do passo 1)
let planoResultado = null; // { origem, disciplinas, topicos } — alimenta a tela "Plano pronto"
let montandoDe = "area"; // "area" | "edital" — muda o texto da tela de loading

// Indicador de etapas (done / atual / futura). "Montar plano" é o passo que ENTREGA o plano.
function steps(atual, enxuto) {
  const it = (n, txt) => `<span class="${n < atual ? "done" : n === atual ? "atual" : ""}">${n}. ${txt}</span>`;
  // Concurso ADICIONAL não passa pela IA (é global, já configurada): o passo some do
  // indicador, senão ele prometeria uma etapa que nunca vem.
  if (enxuto) return `<div class="ob-steps">${it(1, "Concurso")} › ${it(2, "Prova e ritmo")} › ${it(4, "Montar plano")}</div>`;
  return `<div class="ob-steps">${it(1, "Concurso")} › ${it(2, "Prova e ritmo")} › ${it(3, "IA")} › ${it(4, "Montar plano")}</div>`;
}

// Campo de tempo em horas + minutos (mesma convenção da tela Configurações).
function campoHM(idBase, totalMin, disabled) {
  const t = Math.max(0, totalMin || 0);
  const h = Math.floor(t / 60);
  const m = t % 60;
  const d = disabled ? "disabled" : "";
  return `<span class="hm-campo">
    <input id="${idBase}-h" type="number" min="0" value="${h}" ${d} /><span class="hm-sep">h</span>
    <input id="${idBase}-m" type="number" min="0" max="59" value="${m}" ${d} /><span class="hm-sep">min</span>
  </span>`;
}

export default function renderOnboarding(root, app) {
  const { store } = app;
  const st = store.get();
  const cfg = st.config;
  // "Meta não definida": nenhuma das 3 metas definida.
  const semMetas = !cfg.metaDiariaMin && !cfg.metaSemanalMin && !cfg.metaMensalMin;

  // Robustez: sem concurso, sempre começa no passo 1.
  if (!st.concurso) passo = 1;

  // Multi-perfil: existe outro concurso para onde voltar? (define a saída do passo 1)
  const outroPerfil = (store.perfis ? store.perfis() : []).find((p) => !p.ativo) || null;

  const hm = (base) => {
    const h = Math.max(0, parseInt(root.querySelector(`#${base}-h`)?.value, 10) || 0);
    const m = Math.max(0, parseInt(root.querySelector(`#${base}-m`)?.value, 10) || 0);
    return h * 60 + m;
  };

  // Finaliza o onboarding e abre a tela "Por onde começar?".
  const irComecar = () => {
    encerrarFluxoNovoConcurso();
    store.finalizarOnboarding();
    app.navigate("comecar");
  };

  // Monta o plano do caminho de ÁREA (offline), com loading progressivo antes do "Plano pronto".
  // O trabalho é síncrono e rápido; o delay é só p/ o feedback.
  const montarPlano = (origem, areaId) => {
    montandoDe = "area";
    passo = "montando";
    app.refresh();
    setTimeout(() => {
      planoResultado = store.montarPlanoInicial({ origem, areaId });
      passo = "pronto";
      app.refresh();
    }, 950);
  };

  // Importa o EDITAL (PDF) do usuário via Visão→JSON (Gemini) e monta o plano a partir dele.
  // Só é oferecido quando a IA (Gemini) está conectada; senão o tile vira o fallback offline.
  const importarEdital = async (file) => {
    if (!file) return;
    montandoDe = "edital";
    passo = "montando";
    app.refresh();
    try {
      const b64 = await arquivoParaBase64(file);
      const estrutura = await store.estruturarEditalDePDF(b64, file.type || "application/pdf");
      if (!estrutura || !estrutura.length) throw new Error("estrutura vazia");
      planoResultado = store.montarPlanoInicial({ origem: "edital", estrutura });
      passo = "pronto";
      app.refresh();
    } catch (e) {
      passo = 4;
      app.refresh();
      toast("Não consegui ler este edital agora (PDF protegido/escaneado ou instabilidade da IA). Tente outro PDF ou escolha uma área.", "erro");
    }
  };

  // -------- LOADING: montando o plano --------
  if (passo === "montando") {
    const edital = montandoDe === "edital";
    root.innerHTML = `
      <div class="ob-card">
        <div class="ob-logo"><span class="orb" style="width:56px;height:56px" aria-hidden="true"></span></div>
        <h1>${edital ? "Lendo seu edital…" : "Montando seu plano…"}</h1>
        <ul class="ob-load">
          ${edital
            ? `<li style="--i:0">${icone("check")}<span>Lendo o PDF com a IA</span></li>
               <li style="--i:1">${icone("check")}<span>Estruturando as disciplinas e tópicos</span></li>
               <li style="--i:2">${icone("check")}<span>Montando seu plano</span></li>`
            : `<li style="--i:0">${icone("check")}<span>Criando as matérias</span></li>
               <li style="--i:1">${icone("check")}<span>Adicionando os tópicos base</span></li>
               <li style="--i:2">${icone("check")}<span>Preparando seu ponto de partida</span></li>`}
        </ul>
        ${edital ? `<p class="muted small u-mt-16">Isso pode levar alguns segundos.</p>` : ""}
      </div>`;
    return;
  }

  // -------- PLANO PRONTO --------
  if (passo === "pronto") {
    if (!planoResultado) { passo = 4; app.refresh(); return; }
    const cargo = st.concurso ? st.concurso.cargo : "seus estudos";
    const dias = cfg.dataProva ? Math.max(0, daysBetween(todayISO(), cfg.dataProva)) : null;
    const r = planoResultado;
    root.innerHTML = `
      <div class="ob-card">
        <div class="ob-logo"><span class="orb" style="width:56px;height:56px" aria-hidden="true"></span></div>
        <h1>Seu plano está pronto!</h1>
        <p class="ob-lead">Montamos um ponto de partida para <b>${esc(cargo)}</b>. Você já pode começar a estudar hoje, e ajustar tudo quando quiser no Edital.</p>
        <div class="ob-plano-kpis">
          <div class="ob-kpi"><b data-count="${r.disciplinas}">${r.disciplinas}</b><span>${r.disciplinas === 1 ? "matéria" : "matérias"}</span></div>
          <div class="ob-kpi"><b data-count="${r.topicos}">${r.topicos}</b><span>${r.topicos === 1 ? "tópico" : "tópicos"}</span></div>
          ${dias != null ? `<div class="ob-kpi"><b data-count="${dias}">${dias}</b><span>${dias === 1 ? "dia p/ a prova" : "dias p/ a prova"}</span></div>` : ""}
        </div>
        <div class="ob-final" style="border:0; justify-content:center; padding-top:6px">
          <button class="btn btn-ghost" data-action="ver-edital">Ver meu plano no Edital</button>
          <button class="btn btn-primary btn-lg" data-action="comecar-agora">${icone("play")} Começar agora →</button>
        </div>
      </div>`;
    bindActions(root, {
      "comecar-agora": () => { store.finalizarOnboarding(); app.navigate("hoje"); },
      "ver-edital": () => { store.finalizarOnboarding(); app.navigate("edital"); },
    });
    return;
  }

  // -------- PASSO 4: Montar seu plano --------
  if (passo === 4) {
    // Import de edital por PDF exige a Visão do Gemini (lê inclusive escaneado). Sem IA,
    // o tile vira o fallback offline (abre o importador do Edital, onde há OCR/colar texto).
    const iaPdf = iaDisponivel(cfg) && cfg.iaProvider === "gemini";
    const editalBtn = iaPdf
      ? `<label class="btn btn-ghost btn-file" data-tip="Lê o PDF do seu edital com a IA (inclusive escaneado) e monta o plano">${icone("upload")} Importar edital (PDF)<input id="ob-edital-file" type="file" accept=".pdf,application/pdf" hidden /></label>`
      : `<button class="btn btn-ghost" data-action="importar-edital" data-tip="Conecte o Gemini (passo anterior) para o Mentor ler o PDF automaticamente">${icone("upload")} Importar edital (PDF)</button>`;
    root.innerHTML = `
      <div class="ob-card ob-wide">
        ${steps(4, !!outroPerfil)}
        <h1>Montar seu plano</h1>
        <p class="ob-lead">Escolha sua <b>área</b> e o Mentor já cria as matérias e os tópicos base para você começar hoje. Prefere seu edital exato? Importe o PDF. Sem pressa? Comece do zero: tudo é editável depois.</p>
        <div class="tile-grid ob-areas">
          ${AREAS.map((a) => {
            const rr = resumoArea(a.id);
            return `<button class="tile-pick" data-action="area" data-area="${a.id}">
              <span class="tile-ico">${icone(a.ico)}</span>
              <span class="tile-lbl">${esc(a.nome)}</span>
              <span class="tile-desc">${esc(a.desc)}</span>
              <span class="tile-meta">${rr.materias} matérias · ${rr.topicos} tópicos</span>
            </button>`;
          }).join("")}
        </div>
        <div class="ob-final">
          <button class="btn btn-ghost" data-action="voltar">← Voltar</button>
          <div class="u-row u-wrap">
            ${editalBtn}
            <button class="btn btn-ghost" data-action="zero">Começar do zero</button>
          </div>
        </div>
      </div>`;
    bindActions(root, {
      voltar: () => { passo = outroPerfil ? 2 : 3; app.refresh(); },
      area: (el) => montarPlano("area", el.getAttribute("data-area")),
      "importar-edital": () => {
        store.finalizarOnboarding();
        toast("Importe o PDF do seu edital aqui: o Mentor estrutura as disciplinas e tópicos.", "ok");
        app.navigate("edital");
      },
      zero: () => irComecar(),
    });
    // Import inline do edital (quando a IA está conectada).
    root.querySelector("#ob-edital-file")?.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importarEdital(f);
    });
    return;
  }

  // -------- PASSO 0: já tem conta ou é a primeira vez? --------
  // Não aparece para concurso ADICIONAL (aí a resposta já é conhecida: é um concurso novo
  // dentro de uma conta que já existe).
  if (!outroPerfil && !st.concurso && !caminho) {
    const podeEntrar = suportaSyncNuvem();
    root.innerHTML = `
      <div class="ob-card">
        <div class="ob-logo">${icone("library")}</div>
        <h1>Bem-vindo ao Mentor Concurso</h1>
        <p class="ob-lead"><b>Seu mentor de estudos para concursos:</b> um ciclo que organiza o que estudar, praticar e revisar até o dia da prova.</p>
        <div class="ob-portas">
          <button type="button" class="ob-porta" data-action="caminho-novo">
            <span class="ob-porta-ico">${icone("rocket")}</span>
            <span class="ob-porta-txt">
              <b>É a minha primeira vez</b>
              <span class="muted small">Monte o seu concurso em 3 passos rápidos.</span>
            </span>
          </button>
          <button type="button" class="ob-porta" data-action="caminho-entrar" ${podeEntrar ? "" : "disabled"}>
            <span class="ob-porta-ico">${icone("lock")}</span>
            <span class="ob-porta-txt">
              <b>Já uso o Mentor</b>
              <span class="muted small">${
                podeEntrar
                  ? "Entre com a sua senha e traga os seus concursos dos outros aparelhos."
                  : "Indisponível aqui: exige um endereço <b>https://</b>."
              }</span>
            </span>
          </button>
        </div>
      </div>`;
    bindActions(root, {
      "caminho-novo": () => { caminho = "novo"; passo = 1; app.refresh(); },
      "caminho-entrar": () => { caminho = "entrar"; app.refresh(); },
    });
    return;
  }

  // -------- ENTRAR: quem já tem conta só precisa da senha --------
  if (caminho === "entrar" && !st.concurso) {
    root.innerHTML = `
      <div class="ob-card">
        <div class="ob-logo">${icone("lock")}</div>
        <h1>Entrar com a sua senha</h1>
        <p class="ob-lead">A mesma senha de sincronização que você usa nos outros aparelhos. Ela traz <b>todos os seus concursos</b>, com edital, materiais, questões e histórico.</p>
        <div class="ob-form">
          <label>Senha de sincronização
            <div class="campo-senha">
              <input id="ob-senha" type="password" autocomplete="current-password" placeholder="a sua frase secreta" />
              <button type="button" class="ver-senha" data-action="ver-senha" data-alvo="ob-senha" aria-label="Mostrar a senha" data-tip="Mostrar/ocultar a senha">${icone("eye")}</button>
            </div>
          </label>
          <div class="ob-final" style="border:0; padding:0; margin-top:4px">
            <button class="btn btn-ghost" data-action="caminho-voltar">← Voltar</button>
            <button class="btn btn-primary btn-lg" data-action="ob-entrar">${icone("lock")} Entrar</button>
          </div>
        </div>
        <p class="ob-jatenho muted small">
          <button type="button" class="lnk" data-action="ajuda-senha">Não sei a minha senha</button>
          &nbsp;·&nbsp;
          <button type="button" class="lnk" data-action="caminho-novo">Começar do zero</button>
        </p>
      </div>`;
    bindActions(root, {
      "caminho-voltar": () => { caminho = null; app.refresh(); },
      // Olho do campo de senha: sem ele, quem erra uma frase longa não tem como saber onde.
      // Não usa app.refresh() de propósito — o refresh reconstruiria o campo e apagaria o que
      // já estava digitado.
      "ver-senha": (el) => {
        const inp = root.querySelector("#" + el.getAttribute("data-alvo"));
        if (!inp) return;
        const mostrando = inp.type === "text";
        inp.type = mostrando ? "password" : "text";
        el.innerHTML = icone(mostrando ? "eye" : "eye-off");
        el.setAttribute("aria-label", mostrando ? "Mostrar a senha" : "Ocultar a senha");
        inp.focus();
      },
      "ajuda-senha": () => abrirAjudaSenha(),
      "caminho-novo": () => { caminho = "novo"; passo = 1; app.refresh(); },
      "ob-entrar": async () => {
        const frase = (root.querySelector("#ob-senha")?.value || "").trim();
        if (!frase) return toast("Digite a sua senha de sincronização.", "erro");
        toast("Entrando…");
        try {
          await restaurarDaNuvem(frase);
          caminho = null;
          toast("Pronto! Os seus dados vieram para este aparelho.", "ok");
          app.refresh();
        } catch (e) {
          const msg = e.code === "COFRE_VAZIO" ? "Não encontrei dados para essa senha. Confira a senha, ou comece do zero."
            : e.code === "SENHA_ERRADA" ? "Senha incorreta para este cofre."
            : "Não consegui entrar: " + e.message;
          toast(msg, "erro");
        }
      },
    });
    return;
  }

  // -------- PASSO 1: Concurso (obrigatório) --------
  if (passo === 1) {
    root.innerHTML = `
      <div class="ob-card">
        ${
          // Multi-perfil: um concurso RECÉM-CRIADO cai aqui, e o onboarding é tela cheia,
          // sem topbar nem seletor. Sem esta saída o usuário fica preso no perfil novo,
          // sem como voltar ao anterior se criou por engano.
          outroPerfil
            ? `<div class="ob-voltar">
                <button type="button" class="lnk ob-voltar-alvo" data-action="ob-voltar" data-tip="Sai daqui sem perder nada: este concurso fica vazio, para configurar depois.">${icone("arrow-left")} Voltar para <b>${esc(outroPerfil.nome)}</b></button>
                <button type="button" class="lnk muted small ob-voltar-descartar" data-action="ob-descartar">Descartar</button>
              </div>`
            : ""
        }
        <div class="ob-logo">${icone("library")}</div>
        <h1>${outroPerfil ? "Novo concurso" : "Vamos começar"}</h1>
        <p class="ob-lead">${
          outroPerfil
            ? "Este concurso começa vazio: <b>edital, materiais, questões e histórico próprios</b>. O que você já tem no outro fica intacto."
            : "Informe o concurso que você vai prestar. Tudo o mais é ajustável depois."
        }</p>
        <p class="ob-steps" style="justify-content:center; display:flex">São só 3 passos rápidos. Comece informando o concurso.</p>
        ${outroPerfil ? "" : `<div class="ob-tema">
          <span class="ob-tema-label">Aparência</span>
          <div class="tema-opcoes">
            <button type="button" class="tema-opt ${(temaOb ?? cfg.tema) !== "escuro" ? "on" : ""}" data-action="set-tema" data-tema="claro"><span class="tema-amostra tema-amostra-claro"></span><span>Claro</span></button>
            <button type="button" class="tema-opt ${(temaOb ?? cfg.tema) === "escuro" ? "on" : ""}" data-action="set-tema" data-tema="escuro"><span class="tema-amostra tema-amostra-escuro"></span><span>Escuro</span></button>
          </div>
        </div>`}
        <div class="ob-form">
          <label>Qual concurso você vai prestar? <span class="ob-tag-req">obrigatório</span>
            <input id="ob-cargo" type="text" value="${esc(st.concurso ? st.concurso.cargo : "")}" placeholder="Ex.: Escrevente Técnico Judiciário · TJSP" />
          </label>
          <label>Banca <span class="ob-tag-opt">opcional</span>
            <input id="ob-banca" type="text" value="${esc(st.concurso ? st.concurso.banca : "")}" placeholder="Ex.: VUNESP" />
          </label>
          <div class="ob-final" style="border:0; padding:0; margin-top:4px">
            <button class="btn btn-ghost" data-action="pular-tudo" data-tip="Cria o concurso, conecta a IA e já abre o edital. As metas ficam para depois, em Configurações.">Pular para o fim</button>
            <button class="btn btn-primary btn-lg" data-action="criar">Continuar →</button>
          </div>
        </div>
        ${
          // Sem Web Crypto (endereço http:// que não seja localhost, ex.: abrir pelo IP da
          // rede no celular) a restauração não roda — e antes a linha simplesmente sumia,
          // dando a impressão de que o app não sabe trazer os dados de outro aparelho.
          outroPerfil
            ? "" // restaurar traz TODOS os concursos do cofre: não cabe em "criar um concurso"
            : suportaSyncNuvem()
            ? `<p class="ob-jatenho">Já usa o Mentor em outro aparelho? <button type="button" class="lnk" data-action="caminho-entrar">Entrar com a minha senha</button></p>`
            : `<p class="ob-jatenho muted">Para trazer os dados de outro aparelho, abra o Mentor por um endereço <b>https://</b> (a sincronização segura exige conexão protegida).</p>`
        }
        ${outroPerfil ? "" : `<p class="ob-foot">${icone("check")} Tema claro ou escuro &nbsp;·&nbsp; ${icone("check")} Tudo é ajustável depois em Configurações.</p>`}
      </div>`;

    bindActions(root, {
      // Saídas do concurso recém-criado (multi-perfil): voltar para o outro deixando este
      // vazio para configurar depois, ou descartá-lo de vez.
      "ob-voltar": () => {
        if (!outroPerfil) return;
        encerrarFluxoNovoConcurso();
        store.trocarPerfil(outroPerfil.id);
        passo = 1; // o próximo concurso novo recomeça do zero
        app.navigate("hoje");
      },
      "ob-descartar": async () => {
        if (!outroPerfil) return;
        const atual = store.perfis().find((p) => p.ativo);
        if (!atual) return;
        if (!(await confirmar(`Descartar "${atual.nome}"? Ele está vazio: nada do outro concurso é afetado.`))) return;
        // Não deveria haver geração num concurso recém-criado, mas se houver, o descarte é
        // recusado e o aviso não pode dizer "descartado" sobre algo que ficou.
        if (store.removerPerfil(atual.id) === "gerando") {
          return void toast("Há uma geração em andamento. Espere ela terminar para descartar este concurso.", "erro");
        }
        encerrarFluxoNovoConcurso();
        passo = 1;
        app.navigate("hoje");
        toast("Concurso descartado.");
      },
      "set-tema": (el) => {
        temaOb = el.getAttribute("data-tema") === "escuro" ? "escuro" : "claro";
        // aplica ao vivo sem re-render (preserva o que já foi digitado)
        document.documentElement.setAttribute("data-tema", temaOb);
        root.querySelectorAll(".tema-opt").forEach((b) => b.classList.toggle("on", b.getAttribute("data-tema") === temaOb));
      },
      criar: () => {
        if (!salvarConcurso(root, store)) return;
        if (temaOb) store.setConfig({ tema: temaOb });
        passo = 2;
        app.refresh();
      },
      "pular-tudo": () => {
        if (!salvarConcurso(root, store)) return;
        if (temaOb) store.setConfig({ tema: temaOb });
        if (!outroPerfil && !iaDisponivel(store.get().config)) { iaDepoisFim = true; passo = 3; app.refresh(); return; }
        irComecar();
      },
      // Aparelho novo trazendo os dados pela senha (pula o cadastro do concurso).
      "caminho-entrar": () => { caminho = "entrar"; app.refresh(); },
    });
    return;
  }

  // -------- PASSO 2: Prova e ritmo (opcional) --------
  if (passo === 2) {
    root.innerHTML = `
      <div class="ob-card ob-wide">
        ${steps(2, !!outroPerfil)}
        <h1>Prova e ritmo de estudo <span class="ob-tag-opt">opcional</span></h1>
        <p class="ob-lead">Tem data da prova ou uma meta de horas em mente? Informe e o app acompanha seu ritmo. Sem pressa: deixe em branco e ajuste quando quiser em Configurações.</p>
        <div class="ob-form">
          <div class="ob-grupo">
            <h3>${icone("calendar")} Prova</h3>
            <div style="max-width:240px">
              <label class="u-mb-8">Data da prova
                <input id="ob-prova" type="date" value="${esc(cfg.dataProva || "")}" ${cfg.dataProva ? "" : "disabled"} />
              </label>
              <label class="inline small u-fw-regular"><input id="ob-prova-pre" type="checkbox" ${cfg.dataProva ? "" : "checked"} /> Ainda sem data de prova</label>
            </div>
          </div>
          <div class="ob-grupo">
            <h3>${icone("target")} Metas</h3>
            <div class="form-row">
              <label>Meta diária ${campoHM("ob-meta-dia", cfg.metaDiariaMin, semMetas)}</label>
              <label>Meta semanal ${campoHM("ob-meta-sem", cfg.metaSemanalMin, semMetas)}</label>
              <label>Meta mensal ${campoHM("ob-meta-mes", cfg.metaMensalMin, semMetas)}</label>
            </div>
            <label class="inline small" style="font-weight:400; display:flex; width:fit-content"><input id="ob-meta-pre" type="checkbox" ${semMetas ? "checked" : ""} /> Sem meta por enquanto</label>
          </div>
        </div>
        <div class="ob-final">
          <button class="btn btn-ghost" data-action="voltar">← Voltar</button>
          <div class="u-row u-wrap">
            <button class="btn btn-ghost" data-action="pular">Pular</button>
            <button class="btn btn-primary" data-action="salvar">Continuar →</button>
          </div>
        </div>
      </div>`;

    bindActions(root, {
      voltar: () => { passo = 1; app.refresh(); },
      pular: () => { passo = outroPerfil ? 4 : 3; app.refresh(); },
      salvar: () => {
        const metaPre = root.querySelector("#ob-meta-pre").checked;
        store.setConfig({
          dataProva: root.querySelector("#ob-prova-pre").checked ? null : (root.querySelector("#ob-prova").value || null),
          metaDiariaMin: metaPre ? 0 : hm("ob-meta-dia"),
          metaSemanalMin: metaPre ? 0 : hm("ob-meta-sem"),
          metaMensalMin: metaPre ? 0 : hm("ob-meta-mes"),
          // Disponibilidade diária = meta diária (mesmo conceito); alimenta o Mentor.
          dispDiariaMin: metaPre ? 0 : hm("ob-meta-dia"),
        });
        passo = outroPerfil ? 4 : 3;
        app.refresh();
      },
    });
    // Checkboxes "não definida": desabilitam (e zeram) os campos.
    const ligarNaoDef = (chkSel, inputSels, vazio) => {
      root.querySelector(chkSel)?.addEventListener("change", (e) => {
        inputSels.forEach((s) => {
          const el = root.querySelector(s);
          if (el) { el.disabled = e.target.checked; if (e.target.checked) el.value = vazio; }
        });
      });
    };
    ligarNaoDef("#ob-prova-pre", ["#ob-prova"], "");
    ligarNaoDef("#ob-meta-pre", ["#ob-meta-dia-h", "#ob-meta-dia-m", "#ob-meta-sem-h", "#ob-meta-sem-m", "#ob-meta-mes-h", "#ob-meta-mes-m"], "0");
    return;
  }

  // -------- PASSO 3: IA (Onda 6, A16: o Mentor é IA; o caminho fácil é conectar, sem IA é a exceção) --------
  const conectada = iaDisponivel(cfg);
  root.innerHTML = `
    <div class="ob-card ob-wide">
      ${steps(3, !!outroPerfil)}
      <h1>Conecte a IA do Mentor</h1>
      <p class="ob-lead">O Mentor é um tutor com IA: cria questões e flashcards do seu material, corrige discursivas, explica cada erro e conversa com você. Para isso ele usa uma <b>chave grátis do Google</b>. Leva uns 2 minutos e não pede cartão.</p>
      ${conectada ? `<p class="ob-ia-ok">${icone("circle-check")} <b>IA conectada.</b> Pode continuar.</p>` : ""}
      <ol class="ob-chave-passos">
        <li>
          <span class="ob-chave-n">1</span>
          <div class="ob-chave-tx">
            <b>Abra o Google AI Studio</b>
            <span class="muted small">Entre com a sua conta Google (a do Gmail serve).</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="abrir-aistudio">${icone("external-link")} Abrir o AI Studio</button>
        </li>
        <li>
          <span class="ob-chave-n">2</span>
          <div class="ob-chave-tx">
            <b>Toque em “Create API key”</b>
            <span class="muted small">(Criar chave de API) e copie a chave que aparece. Ela começa com <code>AQ.</code> (as mais antigas, com <code>AIza</code>).</span>
          </div>
        </li>
        <li>
          <span class="ob-chave-n">3</span>
          <div class="ob-chave-tx ob-chave-campo">
            <b><label for="ob-key">Cole a chave aqui</label></b>
            <div class="ob-chave-linha">
              <input id="ob-key" type="password" value="${esc(cfg.iaKey || "")}" placeholder="Começa com AQ. ou AIza" autocomplete="off" spellcheck="false" />
              <button type="button" class="btn btn-ghost btn-sm" data-action="testar">${icone("plug-zap")} Testar</button>
            </div>
            <span class="small" id="ob-ia-msg" role="status" aria-live="polite"></span>
          </div>
        </li>
      </ol>
      <p class="muted small ob-chave-pe">Depois, em Configurações, dá para acrescentar uma segunda chave (de outra conta Google), que dobra o limite diário.</p>
      <div class="ob-final">
        <button class="btn btn-ghost" data-action="voltar">← Voltar</button>
        <div class="u-row u-wrap ob-final-ia">
          <button type="button" class="lnk ob-sem-ia" data-action="offline">Continuar sem IA por enquanto</button>
          <button class="btn btn-primary btn-lg" data-action="concluir">Continuar →</button>
        </div>
      </div>
    </div>`;

  const setMsg = (html, cor) => {
    const m = root.querySelector("#ob-ia-msg");
    if (m) { m.innerHTML = html; m.style.color = cor || ""; }
  };
  const chave = () => (root.querySelector("#ob-key")?.value || "").trim();
  const avancar = () => {
    passo = 4;
    if (iaDepoisFim) { iaDepoisFim = false; irComecar(); return; }
    app.refresh();
  };
  let testando = null;
  // Testa e grava. Devolve true se conectou.
  const testar = async () => {
    const k = chave();
    if (!k) { setMsg("Cole a chave antes de testar.", "var(--danger)"); return false; }
    if (testando) return testando;
    const botao = root.querySelector('[data-action="testar"]');
    if (botao) { botao.disabled = true; botao.classList.add("carregando"); }
    setMsg("Testando a chave…");
    testando = (async () => {
      const c = { iaProvider: "gemini", iaKey: k, iaModelo: "" };
      try {
        const { ok } = await testarConexao(c);
        if (!ok) { setMsg("A chave respondeu de um jeito inesperado. Confira se copiou a chave inteira.", "var(--danger)"); return false; }
        store.setConfig(c);
        setMsg(`${icone("circle-check")} Chave aceita: a IA está conectada.`, "var(--success)");
        return true;
      } catch (e) {
        setMsg(chaveRecusada(e)
          ? "O Google não aceitou esta chave. Confira se copiou a chave inteira (começa com AQ. ou AIza) ou crie outra no AI Studio."
          : esc(msgErro(e, "Não consegui testar a chave agora.")), "var(--danger)");
        return false;
      } finally {
        testando = null;
        if (botao) { botao.disabled = false; botao.classList.remove("carregando"); }
      }
    })();
    return testando;
  };

  bindActions(root, {
    voltar: () => { iaDepoisFim = false; passo = 2; app.refresh(); },
    "abrir-aistudio": async () => {
      const ok = await abrirLinkExterno("https://aistudio.google.com/apikey");
      if (!ok) setMsg("Não consegui abrir o navegador. Abra este endereço: aistudio.google.com/apikey", "var(--danger)");
    },
    offline: () => { if (!conectada && !chave()) store.setConfig({ iaProvider: "offline" }); avancar(); },
    testar: () => testar(),
    concluir: async () => {
      if (iaDisponivel(store.get().config) && (!chave() || chave() === (store.get().config.iaKey || "").trim())) return avancar();
      if (!chave()) {
        setMsg("Cole a chave para conectar a IA, ou use “Continuar sem IA por enquanto”.", "var(--danger)");
        root.querySelector("#ob-key")?.focus();
        return;
      }
      if (await testar()) avancar();
    },
  });
  // Colou a chave: testa sozinho.
  root.querySelector("#ob-key")?.addEventListener("paste", () => setTimeout(() => { if (chave().length >= 30) testar(); }, 50));
}

// Valida e cria/atualiza o concurso a partir dos campos do passo 1.
// Faltando o concurso, o toast sozinho não basta: em tela grande ele aparece longe do campo e
// passa despercebido, dando a impressão de que "Continuar"/"Pular para o fim" estão quebrados.
// Marca o campo e leva o foco até ele; a marca sai assim que o usuário digita.
function salvarConcurso(root, store) {
  const campo = root.querySelector("#ob-cargo");
  const cargo = campo.value;
  const banca = root.querySelector("#ob-banca").value;
  if (!cargo.trim()) {
    campo.classList.add("is-error"); // estado de validação que o CSS já define
    campo.setAttribute("aria-invalid", "true");
    campo.addEventListener("input", () => { campo.classList.remove("is-error"); campo.removeAttribute("aria-invalid"); }, { once: true });
    campo.focus();
    toast("Informe o cargo/concurso.", "erro");
    return false;
  }
  campo.classList.remove("is-error");
  campo.removeAttribute("aria-invalid");
  store.criarConcurso({ cargo, banca });
  return true;
}

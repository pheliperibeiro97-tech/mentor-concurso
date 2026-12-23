// Configurações: camada de IA, Pomodoro, concurso e dados.
// "Ver senha" é estado de MÓDULO, não do DOM: o app re-renderiza a cada mudança do store
// (inclusive quando uma sincronização termina), e um bloco montado à mão sumia sozinho.
let senhaVisivel = false;
let codigoVisivel = false; // código do cofre (Onda 4), oculto até pedir
import { dicaInfo, bindActions, toast, header, confirmar, ligarDropZone, escolher, escolherData, campoEscolhaHTML, abrirAjudaSenha } from "../ui.js";
import { abrirDadosConcurso } from "./concurso-dados.js";
import { pesoTexto, encolheriaTexto, guardarCopiaObrigatoria, montarCopiaProtegida, dispositivoId } from "../sync.js";
import { analisarRestauracao } from "../restauracao.js";
import { baixarRelatorio, compartilharRelatorio, EMAIL_SUPORTE, APP_VERSION } from "../erro-log.js";
import { verificarAtualizacao } from "../updater.js";
import { setEstiloAlarme, tocarAlarmeTeste } from "../cronometro.js";
import { esc, fmtData, humanizarErroIA } from "../util.js";
import { icone } from "../icones.js";
import { RETA_OPCOES, retaDiasDe } from "../reta.js";
import { backendName, espacoDoNavegador } from "../persistence.js";
import { MODELO_PADRAO, testarConexao, iaDisponivel, GEMINI_FALLBACKS } from "../ia-provider.js";
import { NAV_ITENS, NAV_FIXOS, ordemNavEfetiva, gruposNav } from "../main.js";
import { abrirGuia } from "./ajuda.js";
import { estadoSyncNuvem, suportaSyncNuvem, conectarNuvem, sincronizarNuvem, desconectarNuvem, resolverPendenciaNuvem, sugerirFraseSenha, restaurarBackupConflito, codigoDoCofre, fecharEnderecoAntigo } from "../sync-nuvem.js";
import { listarBackupsConflito } from "../sync.js";
import { versoesDoConflito } from "../mesclagem.js";
import { cota, impressao } from "../ia-cota.js";

// ---- Cota da IA (frente 70, Onda 1) ---------------------------------------------------------
// Sem custo nem teto (decisão D1 de 19/12/2026): a cota é grátis e o controle fica no AI Studio.
// O cartão diz como o Mentor usa a cota e o que está esgotado hoje neste aparelho.
// Tipo da chave informado pelo aluno (store.planoIA faz o mesmo; aqui só para a tela).
const planoAtual = (cfg) => (cfg.iaPlano === "gratuito" || cfg.iaPlano === "pago" ? cfg.iaPlano : cfg.transcricaoChavePagaEm ? "pago" : "");
const NOME_MODELO = {
  "gemini-3-flash-preview": "Gemini 3 Flash", "gemini-3.8-flash": "Gemini 3.8 Flash", "gemini-3.6-flash": "Gemini 3.6 Flash",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite", "gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite", "gemini-2.5-flash-lite": "Gemini 2.5 Flash Lite",
};
const nomeModelo = (m) => NOME_MODELO[m] || m;
// As três chaves do Gemini, na ordem em que o Mentor as usa. Cada uma tem uma observação livre
// (`<campo>Nota`), só deste aparelho, para o aluno lembrar de qual conta Google ela é.
const CHAVES_IA = [
  { campo: "iaKey", id: "cfg-key", nome: "chave principal", rotulo: "Chave de API", vazio: "cole a chave aqui" },
  { campo: "iaKeyReserva", id: "cfg-key2", nome: "chave reserva", rotulo: "Chave reserva", vazio: "opcional. Dobra a cota grátis", dica: "Opcional e recomendada. Uma 2ª chave grátis do Gemini (de outra conta Google) dobra a cota: o Mentor passa para ela quando a principal chega ao limite por minuto ou do dia, ou quando um modelo não existe para a principal. É também por ela que a pesquisa na web costuma funcionar." },
  { campo: "iaKeyTerceira", id: "cfg-key3", nome: "terceira chave", rotulo: "Terceira chave", vazio: "opcional. Mais cota grátis", dica: "Opcional. Uma 3ª chave grátis (de outra conta Google) entra depois da reserva, quando as duas chegam ao limite." },
];
function campoChaveIA(cfg, c, inativa) {
  const salva = !!(cfg[c.campo] || "").trim();
  const nota = cfg[c.campo + "Nota"] || "";
  return `<div class="cfg-chave">
    <label for="${c.id}">${c.rotulo}${c.dica ? " " + dicaInfo(c.dica) : ""}</label>
    <div class="cfg-chave-linha">
      <input id="${c.id}" type="password" value="" autocomplete="off" placeholder="${salva ? "chave salva (em branco = manter)" : c.vazio}" ${inativa ? "disabled" : ""} />
      <input class="cfg-chave-nota" data-nota="${c.campo}Nota" type="text" maxlength="80" autocomplete="off" spellcheck="false" value="${esc(nota)}" placeholder="de qual conta Google é? (ex.: e-mail)" aria-label="Observação da ${c.nome}: de qual conta ela é" ${inativa ? "disabled" : ""} />
    </div>
    ${salva ? `<button type="button" class="lnk cfg-key-limpar" data-action="limpar-chave" data-alvo="${c.campo}">${icone("trash-2")} remover a ${c.nome}</button>` : ""}
  </div>`;
}
function cartaoCotaIA(cfg) {
  if (cfg.iaProvider !== "gemini") return "";
  const rotuloChave = (imp) => {
    for (const c of CHAVES_IA) {
      const v = (cfg[c.campo] || "").trim();
      if (v && impressao(v) === imp) { const nota = (cfg[c.campo + "Nota"] || "").trim(); return c.nome + (nota ? ` (${esc(nota)})` : ""); }
    }
    return "";
  };
  const hora = (t) => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
  const dia = (t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const itens = cota.situacao()
    .map((x) => ({ ...x, quem: rotuloChave(x.chave) }))
    .filter((x) => x.quem)
    .map((x) => `<li>${esc(nomeModelo(x.modelo))} · ${x.quem}: ${x.motivo === "404" ? "não disponível para esta chave" : x.web || x.motivo === "pesquisa" ? "pesquisa na web sem cota" : "cota de hoje usada"} <span class="muted">(${x.motivo === "404" ? `tento de novo em ${esc(dia(x.ate))}` : `volta em ${esc(hora(x.ate))}`})</span></li>`);
  const infoCota = "Limites do plano grátis do Google AI Studio, por chave e por modelo. O Mentor escolhe a IA por tarefa: o que pede raciocínio (gerar e revisar questões e flashcards, corrigir discursivas, comentar e conversar sobre a questão, comentar o simulado, analisar o progresso) começa no Gemini 3 Flash e, quando a cota dele acaba no dia, passa sozinho ao 3.5 Flash Lite com raciocínio alto. O resto começa no Gemini 3.1 Flash Lite. O limite por minuto ele espera sozinho; a cota do dia volta por volta das 5h (horário de Brasília).";
  return grupoCfg(`Cota da IA ${dicaInfo(infoCota, { assunto: "a cota da IA", pos: "baixo" })}`,
    linha({ rot: "Esgotado hoje neste aparelho", frase: itens.length ? "" : "Nada esgotado hoje.", ctrl: "", largo: true }).replace("</span></div>", `</span>${itens.length ? `<ul class="small u-m-0 cfg-cota-lista">${itens.join("")}</ul>` : ""}</div>`));
}

// ---- PDFs dos materiais neste computador (só desktop) -------------------------------------
// O caminho do PDF original muda de máquina para máquina. Aqui o usuário diz, UMA vez por computador,
// em que pastas estão os materiais; o Mentor acha cada arquivo por elas (src/arquivos-locais.js).
// Nada disto sincroniza: cada aparelho tem as suas pastas.
let ultimoReencontro = null; // { texto, ambiguos: [{ id, titulo, arquivo, opcoes: [caminho] }] }
// Mostra a pasta pai e o arquivo: é o que distingue duas opções com o mesmo nome.
const rotuloOpcao = (c) => { const p = String(c).split(/[\\/]+/).filter(Boolean); return p.slice(-3).join(" › "); };
function resultadoReencontroHTML() {
  if (!ultimoReencontro) return "";
  const amb = (ultimoReencontro.ambiguos || []).slice(0, 20);
  const lista = amb.length ? `<div class="cfg-ambiguos u-mt-8"><p class="small u-m-0"><b>Escolha o arquivo certo</b> destes materiais (há mais de um com o mesmo nome):</p>${amb.map((m, i) => `<div class="cfg-amb"><span class="cfg-amb-tit">${esc(m.titulo || m.arquivo)}</span><span class="cfg-amb-ops">${m.opcoes.slice(0, 6).map((c, j) => `<button type="button" class="btn btn-soft btn-sm" data-action="usar-opcao-pdf" data-i="${i}" data-j="${j}" title="${esc(c)}">${esc(rotuloOpcao(c))}</button>`).join("")}</span></div>`).join("")}${ultimoReencontro.ambiguos.length > 20 ? `<p class="muted small u-m-0">… e mais ${ultimoReencontro.ambiguos.length - 20}. Depois destes, use Reencontrar de novo.</p>` : ""}</div>` : "";
  return ultimoReencontro.texto + lista;
}
function cartaoPdfsNoComputador(store) {
  if (!store.podeVincularArquivo()) return "";
  if (!store.get().documentos.some((d) => d.caminhoOriginal && /\.pdf$/i.test(d.caminhoOriginal))) return "";
  const pastas = store.raizesMateriais();
  return `<h3 class="cfg-grp-tit">PDFs dos materiais neste computador ${dicaInfo("Para ler e grifar o PDF, o Mentor precisa achar o arquivo original aqui. Indique a pasta onde estão os seus materiais (OneDrive, disco…). Vale só para este computador: em outro, você indica a pasta de lá e um não atrapalha o outro. Se os arquivos estão no OneDrive, marque a pasta como “Sempre manter neste dispositivo” para abrirem na hora e sem internet.", { assunto: "as pastas dos PDFs", pos: "baixo" })}</h3><section class="card cfg-grp cfg-pdfs" id="cfg-pdfs-pc">
    <p class="small u-m-0" id="cfg-pdfs-status" role="status">Conferindo os arquivos…</p>
    ${pastas.length ? `<ul class="cfg-pastas">${pastas.map((x) => `<li><span class="cfg-pasta-nome" title="${esc(x)}">${icone("folder")}<span class="cfg-pasta-txt"><bdi>${esc(x)}</bdi></span></span><button type="button" class="btn btn-ghost btn-sm" data-action="remover-pasta-materiais" data-pasta="${esc(x)}" aria-label="Remover a pasta ${esc(x)}">${icone("x")}</button></li>`).join("")}</ul>` : ""}
    <div class="form-acoes u-mt-8">
      <button type="button" class="btn btn-soft btn-sm" data-action="adicionar-pasta-materiais">${icone("folder-plus")} Adicionar pasta de materiais</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="reencontrar-pdfs" ${pastas.length ? "" : "disabled"} data-tip="${pastas.length ? "Procura nas pastas acima os PDFs que ainda não foram encontrados, pelo nome do arquivo." : "Adicione uma pasta de materiais primeiro."}">${icone("search")} Reencontrar os PDFs</button>
    </div>
    <div id="cfg-pdfs-resultado" class="small u-mt-8" role="status">${resultadoReencontroHTML()}</div>
  </section>`;
}

// ---- Classificação automática (histórico por item, 29/11/2026) ----------------------------
// Quem pôs o tópico nas questões, erros, flashcards e resumos, e quantas classificações do
// Mentor o usuário corrigiu depois: é o acerto do classificador medido no uso real.
function cartaoClassificacao(store) {
  const e = store.estatisticaClassificacao();
  const total = e.mentor + e.sugestao + e.usuario + e.contexto;
  if (!total) return "";
  const pct = (n) => Math.round((n / total) * 100) + "%";
  const mentor = e.mentor ? `o Mentor classificou sozinho <b>${e.mentor}</b> (${pct(e.mentor)}), e você mudou <b>${e.mentorCorrigido}</b> dessas depois (${Math.round((e.mentorCorrigido / e.mentor) * 100)}%).` : "o Mentor ainda não classificou nenhum sozinho.";
  return grupoCfg("Classificação automática",
    linha({ rot: "Quem classificou os seus itens", frase: `De ${total} ${total === 1 ? "item classificado" : "itens classificados"} desde 29/11/2026: ${mentor}`, info: `${semTagsMod(mentor)} Você escolheu entre as sugestões dele em ${e.sugestao}, na lista completa em ${e.usuario}, e ${e.contexto} vieram do lugar de origem (tópico aberto, material, importação). Se a parte corrigida passar de 1 em 5, o Mentor deveria perguntar mais antes de aplicar.`, assunto: "a classificação automática" }));
}
const semTagsMod = (h) => String(h || "").replace(/<[^>]+>/g, "");

// ---- Conflitos da mesclagem (Onda 1) -------------------------------------------------------
// Nome legível de um caminho de conflito ("perfis/p1.resumos/r1.html" → "Resumos › Contratos").
const NOMES_COLECAO = { questoes: "Questões", resumos: "Páginas do Caderno", flashcards: "Flashcards", topicos: "Tópicos", disciplinas: "Disciplinas", sessoes: "Sessões", documentos: "Materiais", aulas: "Aulas", missoes: "Missões", revisoes: "Revisões", tentativas: "Tentativas", errosManuais: "Erros", mapasMentais: "Mapas mentais", redacoes: "Redações", indicacoes: "Lei seca", notas: "Notas", config: "Configurações" };
function descreverCaminho(st, caminho) {
  const partes = [];
  let alvo = st;
  const re = /([^./]+)|\.([^./]+)|\/([^./]+)/g;
  let m, primeiro = true;
  while ((m = re.exec(caminho))) {
    const chave = primeiro ? m[1] || m[2] : m[2];
    const id = primeiro ? null : m[3];
    primeiro = false;
    if (id !== null && id !== undefined) {
      const item = Array.isArray(alvo) ? alvo.find((x) => x && x.id === id) : null;
      if (item && !(Array.isArray(st.perfis) && st.perfis.includes(item))) partes.push(String(item.titulo || item.nome || item.enunciado || item.frente || id).slice(0, 60));
      alvo = item;
    } else if (chave) {
      if (NOMES_COLECAO[chave]) partes.push(NOMES_COLECAO[chave]);
      alvo = alvo ? alvo[chave] : undefined;
    }
  }
  return partes.join(" › ") || caminho;
}
// Prévia curta de um valor de conflito (texto sem HTML, ou o resumo de um item).
function previa(v) {
  if (v === null || v === undefined) return "(apagado)";
  if (typeof v === "object") return String(v.titulo || v.nome || v.enunciado || v.frente || JSON.stringify(v)).slice(0, 160);
  return String(v).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
}
// Cópias de segurança já listadas (null = ainda não pedidas). Estado de módulo, como o
// "ver senha": sobrevive ao redesenho que cada sincronização automática faz nesta tela.
let backupsSync = null;
function listaBackupsHTML() {
  if (!backupsSync) return `<button class="btn btn-soft btn-sm" data-action="backups-listar">Ver cópias</button>`;
  if (!backupsSync.length) return `<p class="muted small u-m-0">Nenhuma cópia guardada.</p>`;
  return backupsSync.map((b) => {
    const r = b.resumo || {};
    const quando = b.em ? new Date(b.em).toLocaleString("pt-BR") : "?";
    const origem = { "este aparelho": "deste aparelho", nuvem: "da nuvem" }[r.lado] || r.lado;
    const det = [origem, r.conflitos ? r.conflitos + (r.conflitos === 1 ? " conflito" : " conflitos") : "", r.itens ? r.itens + " itens" : ""].filter(Boolean).join(" · ");
    return `<div class="form-acoes u-mt-4"><span class="small">${esc(quando)}${det ? ` <span class="muted">· ${esc(det)}</span>` : ""}</span>
      <button class="btn btn-soft btn-sm" data-action="backup-restaurar" data-chave="${esc(String(b.chave))}">Restaurar</button></div>`;
  }).join("");
}
function blocoConflitosSync(store) {
  const st = store.get();
  const pend = store.conflitosSyncPendentes ? store.conflitosSyncPendentes() : [];
  if (!pend.length) return "";
  const itens = pend.slice(0, 10).map((c) => {
    const v = versoesDoConflito(c);
    const apagado = c.tipo === "apagado-e-editado";
    const rotulo = apagado ? "Apagado num aparelho e editado no outro" : "Editado nos dois aparelhos";
    return `<div class="sync-conflito u-mt-8">
      <p class="small u-m-0"><b>${esc(descreverCaminho(st, c.caminho))}</b> <span class="muted">· ${rotulo}</span></p>
      <p class="small u-m-0 u-mt-4"><span class="muted">Em uso:</span> ${esc(previa(v.mantida))}</p>
      <p class="small u-m-0"><span class="muted">${apagado ? "Alternativa:" : "Outra versão:"}</span> ${esc(apagado ? "apagar o item" : previa(v.outra))}</p>
      <div class="form-acoes u-mt-4">
        <button class="btn btn-soft btn-sm" data-action="conflito-manter" data-id="${esc(c.id)}">Manter como está</button>
        <button class="btn btn-soft btn-sm" data-action="conflito-outra" data-id="${esc(c.id)}">${apagado ? "Apagar" : "Usar a outra versão"}</button>
      </div>
    </div>`;
  }).join("");
  const mais = pend.length > 10 ? `<p class="muted small u-m-0 u-mt-4">E mais ${pend.length - 10}.</p>` : "";
  return `<div class="u-mt-12">
    <p class="small u-m-0"><b>${icone("triangle-alert")} ${pend.length === 1 ? "1 ponto editado" : pend.length + " pontos editados"} nos dois aparelhos.</b> Nada foi perdido: a versão em uso está no lugar e a outra está guardada aqui.</p>
    ${itens}${mais}
  </div>`;
}

// "há X" curto para o status de sincronização.
function haQuanto(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!(ms >= 0)) return "";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

// Aba ativa das Configurações (persiste entre re-renders desta sessão).
let abaCfg = "estudo";
// O autosave re-renderiza a tela, e <details open> volta ao default no HTML novo. Sem
// guardar isto, o painel FECHAVA no meio da digitação (e levava o foco junto): dava para
// digitar o "3" de "30" e ver o campo sumir. Mesmo padrão dos outros estados de abertura
// do app (filtros, alias do dossiê).
let regraAberta = false;

// Texto de ajuda por provedor (onde pegar a chave grátis).
const AJUDA_IA = {
  gemini: 'Chave grátis no Google AI Studio (aistudio.google.com/apikey). Não precisa escolher o modelo: no automático, o Mentor usa o modelo certo para cada tarefa e troca sozinho quando um acaba. Use <b>Testar conexão</b> para conferir a chave.',
  offline: "Sem IA: o núcleo do app funciona, mas a geração de questões/flashcards, o comentário de erros, a correção de mérito e o chat elaborado ficam bloqueados.",
};

// ---- Linhas de ajuste (F74 E7) -----------------------------------------------------------------
// Rótulo e frase curta à esquerda, controle à direita; o detalhe vai no «i» (`dicaInfo`).
// `largo`: o controle é grande (grade de dias, paleta) e desce para baixo do texto.
// `tag: "label"` + `para`: a linha inteira alterna a chave ligada ao `id`.
function linha({ rot, rotId = "", frase = "", info = "", assunto = "", ctrl = "", largo = false, tag = "div", para = "" }) {
  const abre = tag === "label" ? `<label class="cfg-lin${largo ? " cfg-lin-largo" : ""}" for="${esc(para)}">` : `<div class="cfg-lin${largo ? " cfg-lin-largo" : ""}">`;
  return `${abre}<span class="cfg-lin-txt"><span class="cfg-lin-rot">${rotId ? `<span id="${esc(rotId)}">${rot}</span>` : rot}${info ? " " + dicaInfo(info, { assunto, pos: "baixo" }) : ""}</span>${frase ? `<span class="cfg-lin-frase">${frase}</span>` : ""}</span>${ctrl ? `<span class="cfg-lin-ctrl">${ctrl}</span>` : ""}${tag === "label" ? "</label>" : "</div>"}`;
}
// Interruptor do app (input de verdade, desenhado pelo CSS `.cfg-sw`): mantém teclado, foco e leitor de tela.
const chave = (id, on, rot, extra = "") => `<input id="${id}" type="checkbox" class="cfg-sw" role="switch" aria-label="${esc(rot)}" ${on ? "checked" : ""} ${extra} />`;
const linhaChk = (id, on, rot, frase = "", info = "") => linha({ tag: "label", para: id, rot, frase, info, assunto: rot.toLowerCase(), ctrl: chave(id, on, rot) });
const grupoCfg = (titulo, corpo) => `<h3 class="cfg-grp-tit">${titulo}</h3><section class="card cfg-grp">${corpo}</section>`;
export default function renderConfig(root, app) {
  const { store } = app;
  // Atalho de outra tela para uma aba (v0.30d: «mudar» no aviso de reta final abre «Estudo»).
  if (app.params && app.params.aba) { abaCfg = app.params.aba; app.params.aba = null; }
  // Campo a destacar (v0.31: «Definir em Configurações» e «Ajustar» do Acompanhamento).
  let focoCampo = null;
  if (app.params && app.params.focoCampo) { focoCampo = app.params.focoCampo; app.params.focoCampo = null; }
  const st = store.get();
  const cfg = st.config;
  const c = st.concurso;
  const regra = (c && c.regra) || {};
  // No celular/navegador (sem Tauri) alguns recursos são só do app desktop — não mostrar o
  // gatilho no mobile evita o toque que só entrega um aviso negativo.
  const ehDesktop = typeof window !== "undefined" && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__);
  // Provedores ainda sem implementação (desabilitam chave/modelo na tela).
  const iaInativa = ["offline"].includes(cfg.iaProvider);
  // A chave NÃO é renderizada no campo. Ela vinha em `value=`, então o segredo ficava no HTML da
  // página: legível por qualquer extensão, por um "inspecionar elemento" e por qualquer captura
  // de tela da aba. O campo nasce vazio e "vazio" significa "mantenha a que está" — por isso
  // existe um botão explícito para remover, senão não haveria como apagá-la.
  // "Sem meta por enquanto": nenhuma das 3 metas definida.
  const semMetas = !cfg.metaDiariaMin && !cfg.metaSemanalMin && !cfg.metaMensalMin;
  const nt = cfg.notificacoes || {};
  // Sincronização NA NUVEM por senha (funciona no celular e em qualquer navegador).
  const sn = cfg.syncNuvem || {};
  const listaPerfis = store.perfis ? store.perfis() : [];
  const nuvemSuporta = suportaSyncNuvem();
  // A primeira sincronização no formato novo envia o conteúdo de cada material em separado —
  // com a biblioteca do cursinho são centenas de envios, e sem contador isso pareceria um
  // "Sincronizando…" travado por minutos.
  const subindo = sn.subindoConteudo;
  const nuvemStatus = sn.pendente
    ? `${icone("triangle-alert")} Decisão necessária`
    : subindo && subindo.total
    ? `Enviando materiais… ${subindo.feitos} de ${subindo.total}`
    : sn.sincronizando
    ? "Sincronizando…"
    : sn.ultimoResultado === "erro"
    ? `${icone("triangle-alert")} Erro: ` + esc(sn.erro || "falha")
    : sn.ultimaSync
    ? `Sincronizado ${icone("check")} ` + haQuanto(sn.ultimaSync)
    : "Ainda não sincronizado";

  // ---- Linhas de ajuste (F74 E7): rótulo, frase curta, controle à direita, detalhe no «i» ----
  const tipoChave = planoAtual(cfg);
  const iaOn = iaDisponivel(cfg);
  const modeloAtual = (cfg.iaModelo || "").trim();
  const ehGemini = cfg.iaProvider === "gemini";
  const semTags = (h) => String(h || "").replace(/<[^>]+>/g, "");
  const rotaCampoIA = (id, acao, rotulo, texto, valor) => campoEscolhaHTML({ acao, id, rotulo, texto, dados: { valor } });
  const quando = (iso) => (iso ? fmtData(iso) : "");
  const concDados = store.dadosConcurso();
  const resumoConcurso = [concDados.cargo, concDados.banca, concDados.ano].filter(Boolean).join(" · ");
  const PAL = { floresta: [["#F4F3EB", "#176B58"], ["#111916", "#4FA88A"]], azul: [["rgb(241, 244, 249)", "rgb(29, 78, 216)"], ["rgb(10, 15, 27)", "rgb(122, 167, 255)"]], neutra: [["rgb(246, 246, 247)", "rgb(32, 32, 36)"], ["rgb(12, 12, 13)", "rgb(230, 230, 233)"]], ameixa: [["rgb(246, 243, 250)", "rgb(109, 40, 217)"], ["rgb(16, 12, 26)", "rgb(180, 152, 255)"]] };
  const amostraPaleta = (v) => `<span class="pal-amostra pal-dupla" aria-hidden="true">${PAL[v].map(([bg, pr]) => `<i style="--c:${bg};--p:${pr}"></i>`).join("")}</span>`;
  const modeloOpcoes = ehGemini ? GEMINI_FALLBACKS : [];
  const nomeAlarme = { curto: "Curto (1 toque)", longo: "Longo (3 toques)", insistente: "Insistente (6 toques)" };
  const alarmeAtual = cfg.somAlarme || "longo";
  const marcAtual = cfg.paletaMarcacao || "padrao";
  const nomeMarc = { padrao: "Padrão", daltonismo: "Daltonismo (Okabe-Ito)", contraste: "Alto contraste" };

  root.innerHTML = `
    ${header("Configurações", "Ajuste a IA, o ritmo de estudo e seus dados", `<button type="button" class="btn btn-ghost btn-sm" data-action="abrir-guia" data-tip="Manual completo: o que cada tela faz, como o Mentor IA funciona e como tudo se conecta.">${icone("book-open")} Guia</button>`)}

    <div class="seg u-mb-16" role="tablist">
      <button data-aba-btn="estudo">${icone("target")} Estudo</button>
      <button data-aba-btn="ia">${icone("bot")} IA</button>
      <button data-aba-btn="aparencia">${icone("palette")} Aparência</button>
      <button data-aba-btn="conta">${icone("database")} Dados</button>
      <button data-aba-btn="sobre">${icone("info")} Sobre</button>
    </div>

    <div class="cfg-aba" data-aba="estudo" ${abaCfg === "estudo" ? "" : "hidden"}>
    ${grupoCfg("Metas e prova",
      linha({ rot: "Data da prova", frase: "Define a reta final e a contagem de dias.", ctrl: campoEscolhaHTML({ acao: "cfg-esc-prova", id: "cfg-prova", rotulo: "Data da prova", texto: cfg.dataProva ? fmtData(cfg.dataProva) : "", vazio: "Escolher a data", icone: "calendar-days", dados: { valor: cfg.dataProva || "", vazio: "Escolher a data" } }).replace("<button ", cfg.dataProva ? "<button " : "<button disabled ") }) +
      linhaChk("cfg-prova-pre", !cfg.dataProva, "Ainda sem data de prova") +
      linha({ rot: "Meta diária", frase: "Tudo opcional. As metas são comparadas com o tempo realizado no Acompanhamento.", ctrl: campoHM("cfg-meta-dia", cfg.metaDiariaMin, semMetas) }) +
      linha({ rot: "Meta semanal", ctrl: campoHM("cfg-meta-sem", cfg.metaSemanalMin, semMetas) }) +
      linha({ rot: "Meta mensal", ctrl: campoHM("cfg-meta-mes", cfg.metaMensalMin, semMetas) }) +
      linhaChk("cfg-meta-pre", semMetas, "Sem meta por enquanto") +
      linha({ rotId: "cfg-reta-rot", rot: "Reta final começa", frase: "Quantos dias antes da prova.", info: "O mesmo início vale para o aviso, Montar a semana, as sugestões de avulsas e o refino com IA.", assunto: "a reta final",
        ctrl: `<span class="cfg-reta"><span class="seg seg-sm" role="group" aria-labelledby="cfg-reta-rot">${RETA_OPCOES.map((n) => `<button type="button" data-action="cfg-reta-dias" data-v="${n}" class="${retaDiasDe(cfg) === n ? "on" : ""}" aria-pressed="${retaDiasDe(cfg) === n}">${n} dias</button>`).join("")}</span></span>` })
    )}
    ${grupoCfg("Rotina",
      linha({ rot: "Dias de estudo", frase: `<b class="num">${7 - (cfg.diasFolga || []).length}</b> ${7 - (cfg.diasFolga || []).length === 1 ? "dia" : "dias"} por semana. Os desmarcados são folga.`, info: "Os dias desmarcados são considerados folga: somem da agenda do Planejamento e não interrompem a sua sequência de dias seguidos. O contador “X/N” do Hoje usa o total de dias marcados aqui.", assunto: "os dias de estudo", largo: true,
        ctrl: `<div class="dias-estudo-grid">${DIAS_SEMANA.map((nome, d) => {
          const estuda = !store.diaEhFolga(d);
          return `<label class="dia-estudo-chip ${estuda ? "on" : "off"}"><input type="checkbox" data-dia-estudo="${d}" ${estuda ? "checked" : ""} /> ${esc(nome)}</label>`;
        }).join("")}</div>` }) +
      linha({ rot: "Ordem do estudo", frase: "O que o Hoje sugere primeiro.", info: "Muda a ordem em que o Hoje sugere o estudo. O que já foi estudado não muda. “Pelas aulas do cursinho” só tem efeito com o Plano do cursinho montado, no Edital. A mesma escolha fica no ··· do Plano do cursinho.", assunto: "a ordem do estudo",
        ctrl: `<span class="seg seg-sm" role="group" aria-label="Ordem do estudo">${[["edital", "Pelo edital"], ["cursinho", "Pelas aulas do cursinho"]].map(([v, rot]) => `<button type="button" data-action="cfg-ordem-estudo" data-v="${v}" class="${(cfg.baseEstudo || "edital") === v ? "on" : ""}" aria-pressed="${(cfg.baseEstudo || "edital") === v}">${rot}</button>`).join("")}</span>` })
    )}
    ${grupoCfg("Revisão e desempenho",
      linhaChk("cfg-revtop", !!cfg.revisaoTopicoAuto, "Agendar a revisão dos tópicos que eu estudar", "Curva do esquecimento: 24 h, 7 dias, 30 dias.", "Cada sessão de Estudo de um tópico entra na curva do esquecimento. No registro da sessão você pode desmarcar caso não queira agendar. As revisões aparecem na Central de Revisões e no Hoje.") +
      linha({ rot: "Semáforo do desempenho", frase: "Abaixo de “ruim”, vermelho; a partir de “bom”, verde; entre os dois, amarelo.", info: "Define as faixas de cor do aproveitamento (% de acertos) no Acompanhamento.", assunto: "o semáforo",
        ctrl: `<span class="cfg-par"><label class="cfg-par-c">ruim <input id="cfg-perf-ruim" type="number" min="0" max="100" value="${Number(cfg.perfRuim ?? 60)}" aria-label="Limite ruim, em porcentagem" /></label><label class="cfg-par-c">bom <input id="cfg-perf-bom" type="number" min="0" max="100" value="${Number(cfg.perfBom ?? 80)}" aria-label="Limite bom, em porcentagem" /></label><span class="muted small">%</span></span>` })
    )}
    ${grupoCfg("Cronômetro",
      linha({ rot: "Som do alarme", frase: "Quando o bloco termina, o cronômetro toca e segue contando o tempo extra.",
        ctrl: `${campoEscolhaHTML({ acao: "cfg-esc-alarme", id: "cfg-alarme", rotulo: "Som do alarme", texto: nomeAlarme[alarmeAtual] || nomeAlarme.longo, dados: { valor: alarmeAtual } })}<button class="btn btn-ghost btn-sm" data-action="testar-alarme">${icone("bell")} Testar</button>` })
    )}
    </div>

    <div class="cfg-aba" data-aba="ia" ${abaCfg === "ia" ? "" : "hidden"}>
    ${grupoCfg("Conexão",
      linha({ rot: "Estado", frase: iaOn ? "" : "As funções de IA ficam bloqueadas.", info: "O essencial funciona offline. Com a chave, a IA gera, corrige, explica e conversa como um professor, e o que ela produz leva o selo de origem. A chave fica salva apenas na sua máquina.", assunto: "a camada de IA",
        ctrl: `<span class="cfg-estado ${iaOn ? "ok" : "off"}">${icone(iaOn ? "check" : "x")} ${iaOn ? "IA conectada" : "Offline"}</span>` }) +
      linha({ rot: "Provedor", info: semTags(AJUDA_IA[cfg.iaProvider] || ""), assunto: "o provedor", ctrl: rotaCampoIA("cfg-ia", "cfg-esc-ia", "Provedor", ehGemini ? "Google Gemini (chave grátis)" : "Offline (sem IA)", cfg.iaProvider === "gemini" ? "gemini" : "offline") }) +
      linha({ rot: "Modelo das tarefas comuns", frase: "Automático é o recomendado.", ctrl: campoEscolhaHTML({ acao: "cfg-esc-modelo", id: "cfg-modelo", rotulo: "Modelo das tarefas comuns", texto: modeloAtual ? nomeModelo(modeloAtual) : "Automático (o Mentor escolhe por tarefa)", dados: { valor: modeloAtual } }).replace("<button ", iaInativa ? "<button disabled " : "<button ") }) +
      `<div class="cfg-lin cfg-lin-bloco">${(ehGemini ? CHAVES_IA : CHAVES_IA.slice(0, 1)).map((c) => campoChaveIA(cfg, c, iaInativa)).join("")}</div>` +
      (ehGemini ? linha({ rot: "Tipo da sua chave do Gemini", frase: "O app funciona com as duas.", info: "Na gratuita, funções que mandam muitos pedidos (como a transcrição de aulas) vão mais devagar para caber na cota.", assunto: "o tipo da chave",
        ctrl: campoEscolhaHTML({ acao: "cfg-esc-plano", id: "cfg-ia-plano", rotulo: "Tipo da chave do Gemini", texto: { "": "Não informado", gratuito: "Gratuita (Google AI Studio)", pago: "Paga (faturamento ativo)" }[tipoChave], dados: { valor: tipoChave } }) }) : "") +
      `<div class="cfg-lin cfg-lin-bloco"><div class="form-acoes u-m-0">
        <button class="btn btn-primary btn-sm" data-action="salvar-ia">Salvar IA</button>
        ${ehGemini ? `<button class="btn btn-ghost btn-sm" data-action="testar-ia">${icone("plug-zap")} Testar conexão</button>` : ""}
      </div><p class="small u-m-0 u-mt-8" id="ia-msg"></p></div>`
    )}
    ${grupoCfg("O que a IA faz sozinha",
      linhaChk("cfg-mentor-auto", cfg.mentorAutoSemanal !== false, "Mentor IA age sozinho", "Analisa o seu progresso uma vez por dia e explica o resumo da semana no Acompanhamento.", "Quando você entra no app, o Mentor analisa o seu progresso (uma vez por dia) e explica o resumo da semana no Acompanhamento. Desligado, isso só acontece quando você pedir.") +
      linhaChk("cfg-coment-auto", cfg.comentarioAutoErro !== false, "Explicar sozinha cada erro", "Ao errar uma questão ou esquecer um flashcard, sem precisar clicar.", "Quando você erra uma questão ou esquece um flashcard, a IA explica sozinha, sem precisar clicar. Desligado, você pede só pelo botão.") +
      (ehGemini ? linhaChk("cfg-ia-roteador", cfg.iaRoteador !== false, "Usar a IA mais forte no que pede raciocínio", "Recomendado.", "Gerar e revisar questões e flashcards, corrigir discursivas e redações, comentar e conversar sobre a questão e analisar o progresso começam no Gemini 3 Flash e, quando a cota dele acaba no dia, passam ao 3.5 Flash Lite com raciocínio alto. O resto fica na IA rápida.") : "") +
      linha({ rot: "Quanto o Mentor faz sozinho", frase: "O nível de autonomia fica na tela do Mentor.", ctrl: `<button type="button" class="btn btn-soft btn-sm" data-action="ir-autonomia">Abrir o Mentor ${icone("chevron-right")}</button>` })
    )}
    ${cartaoCotaIA(cfg)}
    ${cartaoClassificacao(store)}
    </div>

    <div class="cfg-aba" data-aba="aparencia" ${abaCfg === "aparencia" ? "" : "hidden"}>
    ${grupoCfg("Tema e cores",
      linha({ rot: "Tema", frase: "Claro para ambientes iluminados; escuro reduz o brilho à noite.",
        ctrl: `<span class="seg seg-sm" role="group" aria-label="Tema">${[["claro", "Claro"], ["escuro", "Escuro"]].map(([v, rot]) => `<button type="button" class="tema-opt-seg ${(v === "escuro") === (cfg.tema === "escuro") ? "on" : ""}" data-action="set-tema" data-tema="${v}" aria-pressed="${(v === "escuro") === (cfg.tema === "escuro")}">${rot}</button>`).join("")}</span>` }) +
      linha({ rot: "Paleta", frase: "Cada paleta tem versão clara e escura: vale o tema escolhido.", largo: true,
        ctrl: `<div class="pal-opcoes" role="group" aria-label="Paleta de cores">${[["floresta", "Floresta"], ["azul", "Azul"], ["neutra", "Neutra"], ["ameixa", "Ameixa"]].map(([v, rot]) => `<button class="pal-opt ${(cfg.paletaCores || "floresta") === v ? "on" : ""}" data-action="set-paleta" data-paleta="${v}" aria-pressed="${(cfg.paletaCores || "floresta") === v}">${amostraPaleta(v)}<span>${rot}</span></button>`).join("")}</div>` }) +
      linha({ rot: "Cores dos grifos", frase: "Acessibilidade: a paleta muda só o tom.", info: "As três primeiras cores querem dizer o mesmo no leitor do material, na Lei Seca, na Jurisprudência e nos Resumos.", assunto: "as cores dos grifos", largo: true,
        ctrl: `${campoEscolhaHTML({ acao: "cfg-esc-marcacao", id: "cfg-paleta", rotulo: "Paleta dos grifos", texto: nomeMarc[marcAtual] || nomeMarc.padrao, dados: { valor: marcAtual in nomeMarc ? marcAtual : "padrao" } })}
          <div class="mk-legenda">
            <span class="mk-leg"><i class="mk-dot mk-amarelo"></i>Importante</span>
            <span class="mk-leg"><i class="mk-dot mk-verde"></i>Entendi / revisar</span>
            <span class="mk-leg"><i class="mk-dot mk-vermelho"></i>Cai em prova</span>
            <span class="mk-leg"><i class="mk-dot mk-azul"></i>prazos e valores (Lei Seca)</span>
            <span class="mk-leg"><i class="mk-dot mk-roxo"></i><i class="mk-dot mk-laranja"></i>livres (Lei Seca)</span>
          </div>` })
    )}
    <h3 class="cfg-grp-tit">Barra lateral</h3>
    <details class="cfg-acordeao">
      <summary>${icone("puzzle")} Botões da barra (ordem e visibilidade)</summary>
      <p class="muted small">Reordene com as <b>setas</b> dentro de cada grupo e desligue <b>“visível”</b> para ocultar o que não usa. Ocultar não apaga nada. A ordem dos grupos é fixa (<b>HOJE</b> no topo, <b>Configurações</b> por último).</p>
      <div class="botoes-ordem">
        ${gruposNav(cfg)
          .map((g) => {
            const meio = g.itens.filter((it) => !NAV_FIXOS.includes(it.id));
            return `<div class="nav-grupo-cfg">${esc(g.grupo)}</div>` +
              g.itens
                .map((it) => {
                  if (NAV_FIXOS.includes(it.id)) return botaoLinha(it, { fixo: true });
                  const mi = meio.indexOf(it);
                  return botaoLinha(it, { i: mi, total: meio.length, oculto: (cfg.botoesOcultos || []).includes(it.id) });
                })
                .join("");
          })
          .join("")}
      </div>
    </details>

    <h3 class="cfg-grp-tit">Atalhos</h3>
    <details class="cfg-acordeao">
      <summary>${icone("star")} Atalhos rápidos</summary>
      <p class="muted small">Botões de acesso rápido, na barra lateral, para uma <b>tela</b>, uma <b>disciplina</b> do edital, o <b>dossiê de um tópico</b> ou <b>Questões filtradas por tópico</b>. Defina o nome, o ícone e o destino.</p>
      <div class="form-row">
        <label class="u-grow">Nome <input id="atl-nome" type="text" placeholder="Ex.: Português" /></label>
        <label>Tipo ${campoEscolhaHTML({ acao: "atl-esc-tipo", id: "atl-tipo", rotulo: "Tipo do atalho", texto: "Tela", dados: { valor: "tela" } })}</label>
        <label class="u-grow">Destino ${campoEscolhaHTML({ acao: "atl-esc-alvo", id: "atl-alvo", rotulo: "Destino do atalho", texto: (alvoOpcoes("tela", st)[0] || {}).label || "", dados: { valor: (alvoOpcoes("tela", st)[0] || {}).value || "" } })}</label>
      </div>
      <input id="atl-icone" type="hidden" value="star" />
      <div class="atl-ico-lbl muted small">Ícone</div>
      <div class="ico-palette">${ICONES_ATALHO.map((n) => `<button type="button" class="ico-btn${n === "star" ? " sel" : ""}" data-action="atl-emoji" data-emoji="${n}" title="${n}" aria-label="${n}">${icone(n)}</button>`).join("")}</div>
      <div class="form-row" style="align-items:center">
        <span class="muted small">Aparece na barra lateral.</span>
        <span class="spacer"></span>
        <button class="btn btn-add btn-sm" data-action="add-atalho">Adicionar atalho</button>
      </div>
      <div class="atalhos-lista-cfg">
        ${
          (cfg.atalhos || []).length
            ? cfg.atalhos
                .map(
                  (a, i) => `<div class="atalho-row">
                    <span class="atalho-row-nome"><span class="atalho-row-ic">${icone(a.icone) || icone("star")}</span> ${esc(a.nome)} <span class="muted small">(${esc(rotuloTipo(a.tipo))})</span></span>
                    <span class="spacer"></span>
                    <button class="lnk" data-action="atl-up" data-id="${a.id}" ${i === 0 ? "disabled" : ""} data-tip="Subir" data-tip-pos="cima-dir">${icone("chevron-up")}</button>
                    <button class="lnk" data-action="atl-down" data-id="${a.id}" ${i === cfg.atalhos.length - 1 ? "disabled" : ""} data-tip="Descer" data-tip-pos="cima-dir">${icone("chevron-down")}</button>
                    <button class="lnk lnk-danger" data-action="del-atalho" data-id="${a.id}" data-tip="Remover atalho" data-tip-pos="cima-dir">${icone("x")}</button>
                  </div>`
                )
                .join("")
            : '<span class="muted small">Nenhum atalho ainda.</span>'
        }
      </div>
    </details>

    ${grupoCfg("Lembretes",
      linhaChk("cfg-not-ativar", !!nt.ativar, "Ativar lembretes", ehDesktop ? "Facultativos. Disparam no aplicativo desktop." : "Neste aparelho, só o aviso dentro do app, com ele aberto.", ehDesktop ? "As notificações são facultativas e só disparam no aplicativo desktop. Escolha abaixo quais quer receber." : "Neste aparelho o app não envia notificação do sistema: só o aviso dentro do app, quando ele está aberto. As demais opções aparecem no aplicativo instalado (desktop).") +
      `<div class="not-opcoes" ${nt.ativar ? "" : "data-desativado"}>` +
        linha({ tag: "label", para: "cfg-not-diario", rot: ehDesktop ? "Lembrete diário" : "Aviso diário dentro do app", ctrl: `<input id="cfg-not-horario" type="text" class="cfg-hora" inputmode="numeric" maxlength="5" autocomplete="off" value="${esc(nt.horario || "08:00")}" aria-label="Horário do lembrete, no formato 08:00" />${chave("cfg-not-diario", !!nt.diario, "Lembrete diário")}` }) +
        // Fora do Tauri, dispararNotificacoesDevidas sai cedo: estas 5 caixas ficariam
        // clicáveis e inertes. Só o "aviso diário" acima funciona (é um toast no app).
        (!ehDesktop ? "" :
          linhaChk("cfg-not-revisoes", !!nt.revisoes, "Revisões vencidas", "Flashcards e tópicos.") +
          linhaChk("cfg-not-tarefas", !!nt.tarefasDia, "Tarefas planejadas do dia", "Só um lembrete; é sugestão, nunca cobrança.") +
          linhaChk("cfg-not-mentor", !!nt.mentorPlano, "Revisar o progresso com o Mentor IA", "Lembra a cada cerca de 7 dias; você decide quando rodar.") +
          linhaChk("cfg-not-inatividade", !!nt.inatividade, "Aviso de inatividade", "“Faz N dias que você não estuda”.") +
          linhaChk("cfg-not-marcos", !!nt.marcos, "Marcos e conquistas", "Sequência de dias, simulado, reta final.")) +
      `</div>`
    )}
    </div>

    <div class="cfg-aba" data-aba="conta" ${abaCfg === "conta" ? "" : "hidden"}>
    ${grupoCfg("Concurso",
      linha({ rot: "Dados do concurso", frase: resumoConcurso ? esc(resumoConcurso) : "Cargo, banca, órgão, ano e prova oral.", info: "É o concurso ativo. O mesmo cadastro abre pelo menu do concurso, no topo da tela. Para ter mais de um concurso, use o seletor do topo: cada um guarda o seu próprio edital, materiais, questões e histórico.", assunto: "os dados do concurso",
        ctrl: `<button type="button" class="btn btn-soft btn-sm" data-action="abrir-dados-concurso">${icone("pencil-line")} Abrir</button>` }) +
      `<div class="cfg-lin cfg-lin-bloco"><details class="ed-ajuda" id="cfg-regra-det" ${regraAberta ? "open" : ""}>
        <summary>Regra de aprovação (grupos de matérias)</summary>
        <div class="ed-ajuda-corpo">
          <p class="u-mt-0">Muitos concursos reprovam por <b>piso em um grupo</b>, não pela média: dá para ter média boa e ser eliminado por ficar abaixo do mínimo num bloco só. Preencha se o seu edital tiver essa regra; deixe em branco se não tiver.</p>
          <div class="form-row">
            <label class="u-w-120">Mínimo padrão <input id="cfg-min-grupo" type="number" min="0" max="100" placeholder="%" value="${regra.minGrupo ?? ""}" /></label>
            <label class="u-w-120">Mínimo geral <input id="cfg-min-geral" type="number" min="0" max="100" placeholder="%" value="${regra.minGeral ?? ""}" /></label>
            <label class="u-w-120" data-tip="Quantas questões um grupo precisa ter para o app dar veredito. Abaixo disso ele só informa quanto falta para medir. Menor = fala antes e erra mais.">Medir a partir de <input id="cfg-min-amostra" type="number" min="1" placeholder="30" value="${regra.minAmostra ?? ""}" /></label>
          </div>
          <p class="muted small u-mb-8">Ex.: no 192º do TJSP são <b>30%</b> em cada bloco e <b>60%</b> de média. Se o seu edital pedir percentuais <b>diferentes por grupo</b>, use os campos abaixo.</p>
          ${
            st.disciplinas.length
              ? `<p class="u-mb-4"><b>A que grupo pertence cada disciplina</b></p>
                 <div class="cfg-grupos">${st.disciplinas
                   .map(
                     (d) => `<label class="cfg-grupo-linha"><span>${esc(d.nome)}</span>
                       <input type="text" id="cfg-grupo-${d.id}" data-grupo-disc="${d.id}" value="${esc(d.grupo || "")}" placeholder="sem grupo" /></label>`
                   )
                   .join("")}</div>
                 <p class="muted small u-m-0 u-mt-8 u-mb-12">O nome do grupo é livre: "Bloco I", "Eixo 2", o que o seu edital usar. Disciplinas sem grupo ficam de fora do cálculo.</p>
                 ${
                   store.gruposDisciplinas().length
                     ? `<p class="u-mb-4"><b>Por grupo</b> <span class="muted small">(opcional: mínimo em branco usa o padrão; peso em branco vale 1)</span></p>
                        <div class="cfg-grupos cfg-grupos-num">
                          <div class="cfg-grupo-linha cfg-grupo-cab"><span></span><b>Mínimo</b><b>Peso</b></div>
                          ${store
                            .gruposDisciplinas()
                            .map((g) => {
                              const k = esc(g).replace(/\W/g, "_");
                              return `<div class="cfg-grupo-linha"><span>${esc(g)}</span>
                              <input type="number" min="0" max="100" id="cfg-mg-${k}" data-min-grupo="${esc(g)}"
                                placeholder="${regra.minGrupo ?? "%"}" value="${(regra.minPorGrupo && regra.minPorGrupo[g]) ?? ""}" />
                              <input type="number" min="0" step="0.5" id="cfg-pg-${k}" data-peso-grupo="${esc(g)}"
                                placeholder="1" value="${(regra.pesoPorGrupo && regra.pesoPorGrupo[g]) ?? ""}" /></div>`;
                            })
                            .join("")}
                        </div>
                        <p class="muted small u-m-0 u-mt-8">O <b>mínimo</b> elimina; o <b>peso</b> muda quanto o grupo vale na nota final. São coisas diferentes, e alguns editais têm as duas.</p>`
                     : ""
                 }`
              : `<p class="muted small u-m-0">Monte o edital primeiro para atribuir os grupos.</p>`
          }
        </div>
      </details></div>`
    )}
    <h3 class="cfg-grp-tit">Sincronização ${dicaInfo("Use uma senha e tenha os mesmos dados no celular e nos computadores. Os dados ficam num cofre cifrado na nuvem; a senha cifra tudo de ponta a ponta e nunca sai do aparelho. Não há recuperação de senha, então escolha uma frase fácil de lembrar." + (listaPerfis.length > 1 ? " Uma senha só: o aparelho que a digitar recebe todos os seus concursos." : ""), { assunto: "a sincronização", pos: "baixo" })}</h3>
    <section class="card cfg-grp">
      ${
        nuvemSuporta
          ? `<div class="cfg-lin ${sn.ultimoResultado === "erro" ? "cfg-sync-erro" : ""}"><span class="cfg-lin-txt"><span class="cfg-lin-rot">Estado</span></span><span class="cfg-lin-ctrl"><span class="cfg-estado ${sn.conectado && sn.ultimoResultado !== "erro" ? "ok" : "off"}">${sn.conectado ? `${icone(sn.ultimoResultado === "erro" ? "x" : "check")} Conectado ${icone("lock")}<span class="sync-status-sep">·</span>${nuvemStatus}` : `${icone("x")} Não conectado`}</span></span></div>
            <div class="cfg-lin-bloco cfg-sync-corpo">
            ${
              sn.conectado
                ? `<div class="form-acoes">
                    <button class="btn btn-primary btn-sm" data-action="nuvem-agora" ${sn.sincronizando ? "disabled" : ""} data-tip="Envia ou baixa as alterações agora (o mais recente vence).">${icone("refresh-cw")} Sincronizar agora</button>
                    ${sn.frase ? `<button class="btn btn-ghost btn-sm" data-action="nuvem-ver-senha" data-tip="Mostra a senha guardada neste aparelho: use-a para conectar os outros.">${icone(senhaVisivel ? "eye-off" : "eye")} ${senhaVisivel ? "Ocultar senha" : "Ver senha"}</button>` : ""}
                    <button class="btn btn-ghost btn-sm" data-action="nuvem-desconectar" data-tip="Para de sincronizar neste aparelho e esquece a senha daqui (os dados locais continuam).">Desconectar</button>
                  </div>
                  ${
                    // A senha fica salva EM CLARO neste aparelho (é assim que ele sincroniza
                    // sozinho), então dá para mostrá-la — é o único jeito real de "recuperá-la",
                    // já que ninguém a guarda em lugar nenhum. Botão, e não acordeão: é uma
                    // AÇÃO, e o card já tem o "Como funciona" para recolher texto.
                    sn.frase && senhaVisivel
                      ? `<div class="u-mt-8">
                          <div class="form-acoes">
                            <code class="senha-revelada">${esc(sn.frase)}</code>
                            <button class="btn btn-soft btn-sm" data-action="nuvem-copiar-senha">${icone("copy")} Copiar</button>
                          </div>
                          <p class="muted small u-m-0 u-mt-8">Esta é a senha guardada neste aparelho: use-a para conectar os outros.</p>
                        </div>`
                      : ""
                  }
                  ${
                    // Onda 4: código do cofre (o endereço aleatório) e o fechamento do endereço antigo.
                    sn.cofreId
                      ? `<div class="u-mt-12">
                          <p class="small u-m-0"><b>${icone("link")} Conectar outro aparelho</b>: lá, use a senha e este <b>código do cofre</b>.${sn.enderecoAntigoFechadoEm ? "" : " (Enquanto o endereço antigo estiver aberto, a senha sozinha também funciona.)"}</p>
                          <div class="form-acoes u-mt-8">
                            ${codigoVisivel ? `<code class="senha-revelada">${esc(codigoDoCofre())}</code>` : ""}
                            <button class="btn btn-ghost btn-sm" data-action="nuvem-ver-codigo">${icone(codigoVisivel ? "eye-off" : "eye")} ${codigoVisivel ? "Ocultar código" : "Ver código"}</button>
                            <button class="btn btn-soft btn-sm" data-action="nuvem-copiar-codigo">${icone("copy")} Copiar código</button>
                          </div>
                          ${
                            sn.enderecoAntigoFechadoEm
                              ? `<p class="muted small u-m-0 u-mt-8">${icone("lock")} Endereço antigo fechado em ${esc(fmtData(String(sn.enderecoAntigoFechadoEm)))}: o cofre só é encontrado com o código.</p>`
                              : `<p class="muted small u-m-0 u-mt-8">O cofre mudou para um endereço aleatório; no antigo, derivado da senha, ficou só um ponteiro, e quem adivinhar a senha ainda o encontra por ele. Quando <b>todos</b> os seus aparelhos estiverem na versão 0.9.4 ou mais nova, feche-o: daí em diante um aparelho novo precisa da senha <b>e</b> do código. <button type="button" class="lnk" data-action="nuvem-fechar-antigo">Fechar o endereço antigo</button></p>`
                          }
                        </div>`
                      : ""
                  }`
                : `${
                     // A dica fica GUARDADA NESTE APARELHO e sobrevive ao desconectar — é o
                     // que resta quando você volta a conectar meses depois e não lembra a
                     // frase. (Ela não pode ficar na nuvem: o endereço do cofre é derivado
                     // da própria senha, então buscá-la lá exigiria já saber a senha.)
                     sn.dica
                       ? `<p class="sync-dica small u-m-0 u-mb-8">${icone("lightbulb")} Sua dica: <b>${esc(sn.dica)}</b></p>`
                       : ""
                   }
                   <div class="form-linha u-mt-8">
                     <label class="small" for="nuvem-frase">Senha ${dicaInfo("Esta senha é o endereço e a chave dos seus dados na nuvem: não há conta, nem e-mail de recuperação. Quem a adivinhar lê e sobrescreve o seu estudo, então ela precisa ser difícil de adivinhar e você precisa conseguir lembrar.", { assunto: "a senha" })} <button type="button" class="lnk" data-action="sugerir-frase">${icone("sparkles")} sugerir uma frase</button></label>
                     <div class="campo-senha">
                       <input id="nuvem-frase" type="password" class="input" autocomplete="off" placeholder="uma frase sua, com 3 ou 4 palavras" />
                       <button type="button" class="ver-senha" data-action="ver-senha" data-alvo="nuvem-frase" aria-label="Mostrar a senha" data-tip="Mostrar/ocultar a senha">${icone("eye")}</button>
                     </div>
                   </div>
                   <div class="form-linha u-mt-8">
                     <label class="small" for="nuvem-dica">Dica <span class="muted">(opcional)</span> ${dicaInfo("A dica fica neste aparelho e aparece aqui quando você voltar a conectar. Ela não vai para a nuvem nem para os outros aparelhos.", { assunto: "a dica" })}</label>
                     <input id="nuvem-dica" type="text" class="input" autocomplete="off" maxlength="80" value="${esc(sn.dica || "")}" placeholder="algo que lembre a frase: não escreva a senha aqui" />
                   </div>
                   <div class="form-linha u-mt-8">
                     <label class="small" for="nuvem-codigo">Código do cofre <span class="muted">(se você já tem um cofre)</span> ${dicaInfo("Sem o código, o app procura o cofre pela senha; isso deixa de funcionar quando o endereço antigo for fechado. Você o vê em Configurações, Dados, Sincronização, no aparelho já conectado.", { assunto: "o código do cofre" })}</label>
                     <input id="nuvem-codigo" type="text" class="input" autocomplete="off" spellcheck="false" placeholder="MC1-… (em Configurações › Sincronização, no aparelho já conectado)" />
                   </div>
                   <p class="muted small u-m-0 u-mt-8"><button type="button" class="lnk" data-action="ajuda-senha">Não sei a minha senha</button></p>
                   <div class="form-acoes u-mt-8">
                     <button class="btn btn-primary btn-sm" data-action="nuvem-conectar">${icone("lock")} Conectar</button>
                   </div>`
            }
            ${
              sn.pendente
                ? (() => {
                    const p = sn.pendente;
                    // Mesma contagem de itens dos dois lados, mas ainda assim "reduziria": foi o
                    // peso de TEXTO que disparou a guarda (os documentos continuam lá, mas o
                    // conteúdo extraído de dentro deles sumiu de um dos lados — foi exatamente o
                    // que aconteceu em 09/08/2026).
                    const soTexto = Number(p.local) === Number(p.remoto) && p.textoLocal !== undefined && p.textoRemoto !== undefined;
                    const motivo = soTexto
                      ? `o <b>texto extraído dos materiais</b> encolheu muito de um lado para o outro (mesmo número de documentos, mas o conteúdo de dentro deles não). Costuma acontecer quando um aparelho ficou com o material vazio antes.`
                      : `costuma acontecer quando um aparelho <b>vazio</b> se conecta.`;
                    return `<div class="sync-conflito">
                    <p class="small u-m-0 u-mb-8"><b>${icone("triangle-alert")} A sincronização reduziria os seus dados</b> (aqui: <b>${Number(p.local) || 0} itens</b> · na nuvem: <b>${Number(p.remoto) || 0} itens</b>). Isso ${motivo} Por segurança, nada foi alterado. O que usar?</p>
                    <div class="form-acoes">
                      <button class="btn btn-primary btn-sm" data-action="nuvem-manter-local">Manter os daqui (enviar p/ a nuvem)</button>
                      <button class="btn btn-soft btn-sm" data-action="nuvem-usar-nuvem">Usar os da nuvem (substitui os daqui)</button>
                    </div>
                  </div>`;
                  })()
                : ""
            }
            ${blocoConflitosSync(store)}
            <details class="ed-ajuda u-mt-12" data-backups-sync${backupsSync ? " open" : ""}>
              <summary>Cópias de segurança da sincronização</summary>
              <div class="ed-ajuda-corpo">
                <p class="small u-m-0">Quando dois aparelhos editam a mesma coisa, o app guarda uma cópia dos dois lados por 30 dias. Restaurar <b>junta</b> a cópia aos dados de hoje: o que só existe na cópia volta, e nada do que existe hoje é apagado.</p>
                <div class="u-mt-8" data-lista-backups>${listaBackupsHTML()}</div>
              </div>
            </details>
            <details class="ed-ajuda u-mt-12">
              <summary>Como funciona</summary>
              <div class="ed-ajuda-corpo">
                <p>Você escolhe uma <b>senha</b> (a mesma em todo aparelho) e o app guarda seus dados num <b>cofre cifrado</b> na nuvem. Digite a senha <b>uma vez por aparelho</b> e depois ele sincroniza sozinho: ao <b>abrir</b>, poucos segundos <b>depois de cada alteração</b>, quando você <b>sai do app</b> (troca de aba/aplicativo no celular), quando <b>volta</b> a ele e a cada poucos minutos com ele aberto. A senha cifra tudo de ponta a ponta (nem nós nem o serviço de nuvem conseguem ler) e <b>nunca sai do aparelho</b>. Não há recuperação de senha, então escolha uma frase fácil de lembrar. Os <b>PDFs originais</b> não sobem (ficam em cada aparelho); já o <b>texto extraído</b> sincroniza. Pode usar <b>mais de um aparelho</b>: o que cada um faz se <b>junta</b> na sincronização, item por item. Só quando os dois mudam <b>a mesma coisa</b> (o mesmo resumo, o mesmo campo) o app guarda as duas versões e mostra aqui para você escolher.</p>
              </div>
            </details>
            </div>`
          : `<p class="muted small">A sincronização segura não está disponível aqui (falta o Web Crypto). Ela exige um navegador atual (Chrome, Edge, Safari, Firefox) <b>e</b> um endereço <b>https://</b>. Abrir o app por <code>http://</code> num IP da rede local desliga esse recurso do navegador.</p>`
      }
    </section>

    ${grupoCfg("Materiais",
      linhaChk("cfg-descartar-pdf", !!cfg.descartarPdfAposImport, "Descartar o PDF original ao importar", "Guarda só o texto extraído.", "Economiza espaço e não guarda a cópia do arquivo; mantém o texto. Você perde o visualizador de PDF e o OCR posterior. Não se aplica a páginas que ainda precisam de OCR.")
    )}

    ${cartaoPdfsNoComputador(store)}

    ${grupoCfg("Cópias de segurança",
      linha({ rot: "Armazenamento", frase: `<b>${esc(backendName())}</b> <span id="cfg-espaco"></span>` }) +
      linha({ rot: listaPerfis.length > 1 ? `No concurso ${esc((listaPerfis.find((p) => p.ativo) || {}).nome || "")}` : "No concurso ativo",
        frase: listaPerfis.length > 1 ? `Os outros ${listaPerfis.length - 1} têm os seus próprios.` : "",
        ctrl: `<div class="dados-stats"><span><span class="num">${st.disciplinas.length}</span> disciplinas</span><span><span class="num">${st.topicos.length}</span> tópicos</span><span><span class="num">${st.documentos.length}</span> materiais</span><span><span class="num">${st.questoes.length}</span> questões</span><span><span class="num">${st.flashcards.length}</span> flashcards</span></div>`, largo: true }) +
      linha({ rot: "Backup completo (local)", frase: "Inclui tudo. Só para você: não envie a ninguém.", info: "Inclui seus materiais (com o conteúdo), a chave da sua IA e a senha do seu cofre. Serve para restaurar no seu aparelho e não deve ser enviado a ninguém.", assunto: "o backup completo",
        ctrl: `<button class="btn btn-ghost btn-sm" data-action="exportar-completo">${icone("download")} Baixar</button>` }) +
      linha({ rot: "Backup compartilhável", frase: "Sem o conteúdo dos materiais, a chave da IA e a senha do cofre.", info: "Tira o conteúdo dos materiais (que podem ser protegidos por direito autoral), a chave da IA e a senha do cofre, mantendo o que é seu: questões, flashcards, resumos e marcações. É o seguro para compartilhar.", assunto: "o backup compartilhável",
        ctrl: `<button class="btn btn-ghost btn-sm" data-action="exportar-compartilhavel">${icone("download")} Baixar</button>` }) +
      linha({ rot: "Importar backup", frase: "Substitui todos os dados atuais, de todos os concursos.",
        ctrl: `<label class="btn btn-ghost btn-sm btn-file">${icone("upload")} Escolher arquivo (JSON)<input id="cfg-import" type="file" accept=".json,application/json" hidden /></label>` })
    )}

    <h3 class="cfg-grp-tit cfg-grp-tit-risco">Zona de risco</h3>
    <section class="card cfg-grp">
      <div class="cfg-zona-risco">
        <p class="muted small u-m-0 u-mb-12">Esta ação é <b>irreversível</b> e apaga ${
          listaPerfis.length > 1
            ? `<b>os seus ${listaPerfis.length} concursos</b>: o edital, os tópicos, as questões, os flashcards e os materiais de cada um`
            : "concurso, tópicos, questões, flashcards e materiais"
        }. Faça um backup antes. A <b>conexão com a IA</b> e o <b>tema</b> são mantidos; a <b>sincronização é desconectada</b> (os outros aparelhos ficam com os dados de agora).</p>
        <button class="btn btn-danger btn-sm" data-action="reset" data-tip="Apaga TODOS os dados e reinicia o onboarding. Não há como desfazer.">${icone("trash-2")} Apagar tudo e recomeçar</button>
      </div>
    </section>
    </div>

    <div class="cfg-aba" data-aba="sobre" ${abaCfg === "sobre" ? "" : "hidden"}>
    ${grupoCfg("Ajuda",
      linha({ rot: "Guia do sistema", frase: "O que cada tela faz, como o Mentor IA funciona e como tudo se conecta.", ctrl: `<button type="button" class="btn btn-soft btn-sm" data-action="abrir-guia">${icone("book-open")} Abrir o Guia</button>` }) +
      linha({ rot: "Enviar sugestão", frase: "Abre o seu e-mail com uma mensagem pronta.", ctrl: `<button class="btn btn-ghost btn-sm" data-action="enviar-sugestao">${icone("lightbulb")} Enviar</button>` }) +
      linha({ rot: "Relatar um problema", frase: "Gera um arquivo para anexar ao e-mail de suporte.", info: "O arquivo traz informações técnicas (versão, sistema, erros recentes). Não inclui o conteúdo dos seus estudos.", assunto: "o relato de problema", ctrl: `<button class="btn btn-ghost btn-sm" data-action="gerar-diagnostico">${icone("life-buoy")} Gerar diagnóstico</button>` })
    )}
    ${grupoCfg("Versão",
      linha({ rot: `Versão ${esc(APP_VERSION)}`, frase: ehDesktop ? "Confere se há uma versão mais nova." : "", ctrl: ehDesktop ? `<button class="btn btn-ghost btn-sm" data-action="buscar-update">${icone("refresh-cw")} Procurar atualização</button>` : "" }) +
      linha({ rot: "Créditos", frase: "Desenvolvido por <b>Phelipe Ribeiro da Silva</b>." })
    )}
    </div>`;

  // Abas das Configurações: alterna a visibilidade SEM re-render (preserva edições nos campos).
  const sincronizarAbas = () => {
    root.querySelectorAll(".cfg-aba").forEach((d) => { d.hidden = d.getAttribute("data-aba") !== abaCfg; });
    root.querySelectorAll("[data-aba-btn]").forEach((b) => b.classList.toggle("on", b.getAttribute("data-aba-btn") === abaCfg));
  };
  root.querySelectorAll("[data-aba-btn]").forEach((b) =>
    b.addEventListener("click", () => { abaCfg = b.getAttribute("data-aba-btn"); sincronizarAbas(); })
  );
  sincronizarAbas();

  root.querySelector("#cfg-revtop")?.addEventListener("change", (e) => {
    store.setConfig({ revisaoTopicoAuto: e.target.checked });
    toast(e.target.checked ? "Revisão automática de tópicos ligada." : "Revisão automática de tópicos desligada.");
  });

  // Observação de cada chave: grava ao sair do campo, sem redesenhar a tela.
  // F74 E7: gravar redesenha a tela; com uma chave digitada e ainda não salva, ela se perderia. Nesse caso a
  // observação espera o «Salvar IA», que grava as duas juntas (notasDasChaves).
  root.querySelectorAll(".cfg-chave-nota").forEach((el) => el.addEventListener("change", () => {
    const digitada = [...root.querySelectorAll('.cfg-chave-linha input[type="password"]')].some((i) => i.value.trim());
    if (digitada) return;
    store.setConfig({ [el.getAttribute("data-nota")]: el.value.trim() });
  }));
  root.querySelector("#cfg-ia-roteador")?.addEventListener("change", (e) => {
    store.setConfig({ iaRoteador: e.target.checked });
    toast(e.target.checked ? "Gerar e corrigir vão para o modelo mais forte." : "Todas as tarefas no modelo rápido.");
  });
  root.querySelector("#cfg-coment-auto")?.addEventListener("change", (e) => {
    store.setConfig({ comentarioAutoErro: e.target.checked });
    toast(e.target.checked ? "A IA explica sozinha cada erro." : "A explicação do erro fica no botão.");
  });
  root.querySelector("#cfg-mentor-auto")?.addEventListener("change", (e) => {
    store.setConfig({ mentorAutoSemanal: e.target.checked });
    toast(e.target.checked ? "Mentor IA: análise e explicação da semana automáticas." : "Mentor IA: análise e explicação só quando você pedir.");
  });

  root.querySelector("#cfg-descartar-pdf")?.addEventListener("change", (e) => {
    store.setConfig({ descartarPdfAposImport: e.target.checked });
    toast(e.target.checked ? "Materiais: PDF original será descartado após importar (mantém o texto)." : "Materiais: PDF original será mantido.");
  });

  // Notificações: salva o objeto inteiro a cada mudança (e re-renderiza só ao ligar/desligar o mestre).
  const salvarNotif = (rerender) => {
    // As caixas de notificação do SISTEMA não são renderizadas fora do desktop (lá elas são
    // inertes). Sem este fallback, mexer no aviso diário pelo celular leria `undefined` nas
    // ausentes e GRAVARIA false em todas — apagando, via sincronização, o que você configurou
    // no computador. Campo ausente = mantém o valor atual.
    const atual = store.get().config.notificacoes || {};
    const ler = (sel, chave) => { const el = root.querySelector(sel); return el ? !!el.checked : !!atual[chave]; };
    store.setConfig({
      notificacoes: {
        ativar: ler("#cfg-not-ativar", "ativar"),
        diario: ler("#cfg-not-diario", "diario"),
        horario: normHora(root.querySelector("#cfg-not-horario")?.value) || atual.horario || "08:00",
        revisoes: ler("#cfg-not-revisoes", "revisoes"),
        tarefasDia: ler("#cfg-not-tarefas", "tarefasDia"),
        mentorPlano: ler("#cfg-not-mentor", "mentorPlano"),
        inatividade: ler("#cfg-not-inatividade", "inatividade"),
        marcos: ler("#cfg-not-marcos", "marcos"),
      },
    });
    if (rerender) app.refresh();
  };
  // O horário é um campo de texto do app (sem o seletor de hora do sistema): aceita 8:00, 08:00, 0800 e 8h30.
  const horaEl = root.querySelector("#cfg-not-horario");
  horaEl?.addEventListener("change", () => {
    const h = normHora(horaEl.value);
    if (!h) { horaEl.value = (store.get().config.notificacoes || {}).horario || "08:00"; toast("Use o formato 08:00.", "erro"); return; }
    horaEl.value = h;
  }, true);
  root.querySelector("#cfg-not-ativar")?.addEventListener("change", () => salvarNotif(true));
  ["#cfg-not-diario", "#cfg-not-horario", "#cfg-not-revisoes", "#cfg-not-tarefas", "#cfg-not-mentor", "#cfg-not-inatividade", "#cfg-not-marcos"].forEach((sel) =>
    root.querySelector(sel)?.addEventListener("change", () => salvarNotif(false))
  );

  // ESPAÇO: quanto o app ocupa e quanto o navegador ainda concede. Assíncrono, então preenche
  // depois do render. Sem isto, o aluno só descobria o limite quando a gravação falhava no meio
  // de um import de centenas de apostilas. `persistente: false` é o aviso que importa: significa
  // que o navegador pode apagar tudo para liberar disco.
  espacoDoNavegador().then((e) => {
    const alvo = root.querySelector("#cfg-espaco");
    if (!alvo || !e) return;
    const alerta = e.pctUsado >= 80 ? ` <b style="color:var(--danger-ink)">. Espaço quase no fim</b>` : "";
    const risco = e.persistente
      ? ""
      : ` · <span data-tip="O navegador ainda trata estes dados como cache: ele pode apagá-los para liberar disco. Instalar o app na tela de início costuma resolver.">sujeito a limpeza automática ${icone("info")}</span>`;
    alvo.innerHTML = `· ${e.usadoMB} MB de ${e.cotaMB} MB (${e.pctUsado}%)${alerta}${risco}`;
  });

  // PDFs deste computador: quantos materiais já têm o arquivo achado aqui (confere só os metadados).
  const atualizarPdfsPc = () => {
    const alvo = root.querySelector("#cfg-pdfs-status");
    if (!alvo) return Promise.resolve();
    return store.situacaoPdfsLocais({ aoProgresso: (f) => { const e = root.querySelector("#cfg-pdfs-status"); if (e && f < 1) e.textContent = `Conferindo os arquivos… ${Math.round(f * 100)}%`; } }).then((r) => {
      const el = root.querySelector("#cfg-pdfs-status");
      if (!el) return;
      if (!r.faltam.length) { el.innerHTML = `${icone("check")} <b>${r.achados} de ${r.total}</b> PDFs encontrados neste computador.`; return; }
      const lista = r.faltam.slice(0, 40).map((x) => `<li>${esc(x.titulo)} <span class="muted">(${esc(x.arquivo)})</span></li>`).join("");
      el.innerHTML = `<b>${r.achados} de ${r.total}</b> PDFs encontrados neste computador. ${r.faltam.length === 1 ? "1 ainda não foi encontrado" : `${r.faltam.length} ainda não foram encontrados`}${store.raizesMateriais().length ? "" : ": adicione a pasta onde estão"}.
        <details class="ed-ajuda u-mt-4"><summary>Ver quais não foram encontrados</summary><ul class="cfg-pdfs-faltam">${lista}${r.faltam.length > 40 ? `<li class="muted">… e mais ${r.faltam.length - 40}</li>` : ""}</ul></details>`;
    }).catch(() => { const el = root.querySelector("#cfg-pdfs-status"); if (el) el.textContent = "Não consegui conferir os arquivos agora."; });
  };
  atualizarPdfsPc();

  // O campo de chave nasce VAZIO (a chave não é renderizada no HTML). Então "vazio" quer dizer
  // "não mexi nisto", e não "apague". Devolve `{}` nesse caso, para o `setConfig` nem tocar no
  // campo; devolve `{chave: valor}` quando o usuário digitou algo.
  const chaveOuMantem = (seletor, campo) => {
    const v = (root.querySelector(seletor)?.value || "").trim();
    return v ? { [campo]: v } : {};
  };
  // A chave em uso agora: a digitada, ou a que já está salva. O "Testar" precisa disso, senão
  // testar sem redigitar diria "cole a chave" com a chave salva funcionando.
  const notasDasChaves = () => Object.fromEntries([...root.querySelectorAll(".cfg-chave-nota")].map((el) => [el.getAttribute("data-nota"), el.value.trim()]));
  const chaveEmUso = (seletor, campo) => (root.querySelector(seletor)?.value || "").trim() || (store.get().config[campo] || "").trim();

  if (focoCampo) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = root.querySelector(`#${focoCampo}`);
      if (!el) return;
      const alvo = el.closest(".form-row, .cfg-prova-linha, label") || el;
      alvo.scrollIntoView({ behavior: "smooth", block: "center" });
      alvo.classList.add("item-foco");
      setTimeout(() => alvo.classList.remove("item-foco"), 2200);
      if (!el.disabled) el.focus({ preventScroll: true });
    }));
  }
  // Campos de escolha do app guardam o valor em data-valor (no lugar do <select>).
  const valorDe = (sel) => (root.querySelector(sel)?.getAttribute("data-valor")) || "";
  const pintarEscolha = (el, valor, texto) => { el.setAttribute("data-valor", valor); const s = el.querySelector(".campo-escolha-txt"); if (s) s.textContent = texto || el.getAttribute("data-vazio") || ""; el.classList.toggle("is-vazio", !texto); };
  const escolherEm = async (el, msg, opcoes) => {
    const atual = el.getAttribute("data-valor") || "";
    const v = await escolher(msg, opcoes.map((o) => ({ ...o, cls: String(o.value) === atual ? "btn-primary" : "btn-ghost" })), { lista: true });
    return v === null || v === undefined ? null : { valor: v, texto: (opcoes.find((o) => String(o.value) === v) || {}).label || "" };
  };
  bindActions(root, {
    "abrir-dados-concurso": () => abrirDadosConcurso(app),
    "ir-autonomia": () => app.navigate("mentor"),
    "cfg-esc-ia": async (el) => {
      const r = await escolherEm(el, "Provedor de IA", [{ label: "Offline (sem IA)", value: "offline" }, { label: "Google Gemini (chave grátis)", value: "gemini" }]);
      if (!r || r.valor === (el.getAttribute("data-valor") || "")) return;
      pintarEscolha(el, r.valor, r.texto);
      store.setConfig({ iaProvider: r.valor, ...chaveOuMantem("#cfg-key", "iaKey"), iaModelo: valorDe("#cfg-modelo") });
      app.refresh();
    },
    "cfg-esc-modelo": async (el) => {
      const atual = (store.get().config.iaModelo || "").trim();
      const lista = cfg.iaProvider === "gemini" && atual && !GEMINI_FALLBACKS.includes(atual) ? [atual, ...GEMINI_FALLBACKS] : (cfg.iaProvider === "gemini" ? GEMINI_FALLBACKS : []);
      const r = await escolherEm(el, "Modelo das tarefas comuns", [{ label: "Automático (o Mentor escolhe por tarefa)", value: "" }, ...lista.map((m) => ({ label: nomeModelo(m), value: m }))]);
      if (r) pintarEscolha(el, r.valor, r.texto);
    },
    "cfg-esc-plano": async (el) => {
      const r = await escolherEm(el, "Tipo da sua chave do Gemini", [{ label: "Não informado", value: "" }, { label: "Gratuita (Google AI Studio): sem cobrança, o Google pode usar os dados, cota diária", value: "gratuito" }, { label: "Paga (faturamento ativo): o Google não usa os dados para treino", value: "pago" }]);
      if (!r) return;
      const v = r.valor;
      // Trocar o tipo da chave pede de novo o aceite da transcrição (as consequências mudam).
      store.setConfig({ iaPlano: v || null, transcricaoAceiteEm: null, transcricaoChavePagaEm: null });
      toast(v === "gratuito" ? "Chave gratuita: sem cobrança, dentro da cota do Google." : v === "pago" ? "Chave paga: o Google não usa os dados para treino." : "Tipo da chave: não informado.");
    },
    "cfg-esc-marcacao": async (el) => {
      const r = await escolherEm(el, "Paleta dos grifos", [{ label: "Padrão", value: "padrao" }, { label: "Daltonismo (Okabe-Ito)", value: "daltonismo" }, { label: "Alto contraste", value: "contraste" }]);
      if (!r) return;
      store.setConfig({ paletaMarcacao: r.valor });
      toast("Paleta da marcação atualizada.");
      app.refresh();
    },
    "cfg-esc-alarme": async (el) => {
      const r = await escolherEm(el, "Som do alarme do cronômetro", [{ label: "Curto (1 toque)", value: "curto" }, { label: "Longo (3 toques)", value: "longo" }, { label: "Insistente (6 toques)", value: "insistente" }]);
      if (!r) return;
      store.setConfig({ somAlarme: r.valor });
      setEstiloAlarme(r.valor);
      toast("Salvo.");
    },
    "cfg-esc-prova": async (el) => {
      const v = await escolherData("Data da prova", { atual: el.getAttribute("data-valor") || "" });
      if (v === null || v === undefined) return;
      pintarEscolha(el, v, v ? fmtData(v) : "");
      salvarMetas();
    },
    "atl-esc-tipo": async (el) => {
      const r = await escolherEm(el, "Tipo do atalho", [{ label: "Tela", value: "tela" }, { label: "Disciplina (edital)", value: "disciplina" }, { label: "Tópico (dossiê)", value: "topico" }, { label: "Questões (por tópico)", value: "questoes" }]);
      if (!r) return;
      pintarEscolha(el, r.valor, r.texto);
      const primeiro = alvoOpcoes(r.valor, store.get())[0] || { label: "", value: "" };
      const alvo = root.querySelector("#atl-alvo");
      if (alvo) pintarEscolha(alvo, primeiro.value, primeiro.label);
    },
    "atl-esc-alvo": async (el) => {
      const ops = alvoOpcoes(valorDe("#atl-tipo") || "tela", store.get());
      if (!ops.length || !ops[0].value) return toast("Não há destinos para este tipo ainda.", "erro");
      const r = await escolherEm(el, "Destino do atalho", ops);
      if (r) pintarEscolha(el, r.valor, r.texto);
    },
    // Reta final (v0.30d): um valor só para o app inteiro.
    // A22 (F73 E7): «Ordem do estudo», a mesma escolha do ··· do Plano do cursinho. Muda o Hoje na hora.
    "cfg-ordem-estudo": (el) => {
      const v = el.getAttribute("data-v");
      if ((store.get().config.baseEstudo || "edital") === v) return;
      store.setBaseEstudo(v);
      el.parentElement.querySelectorAll("button").forEach((b) => { const on = b === el; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
      toast(v === "cursinho" ? "O Hoje passa a seguir a ordem das aulas do cursinho." : "O Hoje volta a seguir a ordem do seu edital.");
    },
    "cfg-reta-dias": (el) => {
      const n = parseInt(el.getAttribute("data-v"), 10);
      if (retaDiasDe(store.get().config) === n) return;
      store.setRetaDias(n);
      toast(`A reta final passa a começar ${n} dias antes da prova.`);
    },
    "abrir-guia": () => abrirGuia(),
    "enviar-sugestao": () => {
      // E-mail do desenvolvedor que recebe as sugestões (exclusivo do Mentor).
      const para = EMAIL_SUPORTE;
      const assunto = encodeURIComponent("Sugestão / problema: Mentor Concurso");
      const corpo = encodeURIComponent(
        "Descreva sua sugestão ou o problema (quanto mais detalhe, melhor):\n\n\n" +
        "1. Em qual tela aconteceu?\n2. O que você esperava?\n3. O que aconteceu?\n"
      );
      window.location.href = `mailto:${para}?subject=${assunto}&body=${corpo}`;
    },
    "buscar-update": () => verificarAtualizacao({ silencioso: false }),
    // ---- Sincronização na nuvem por senha (celular + computadores) ----
    "nuvem-conectar": async () => {
      const frase = (root.querySelector("#nuvem-frase")?.value || "").trim();
      const endpoint = (root.querySelector("#nuvem-endpoint")?.value || "").trim();
      const dica = (root.querySelector("#nuvem-dica")?.value || "").trim();
      const codigo = (root.querySelector("#nuvem-codigo")?.value || "").trim();
      if (!frase) return toast("Digite a sua senha de sincronização.", "erro");
      if (dica && dica.toLowerCase() === frase.toLowerCase()) return toast("A dica não pode ser a própria senha.", "erro");
      toast("Conectando…");
      try {
        let r;
        try {
          r = await conectarNuvem(frase, { endpoint, dica, codigo: codigo || undefined, criar: false });
        } catch (e) {
          if (e.code !== "NAO_ENCONTRADO") throw e;
          const criar = await confirmar("Não encontrei um cofre com essa senha. Criar um cofre NOVO com os dados deste aparelho? Se você já tem um cofre em outro aparelho, cancele e preencha o Código do cofre (em Configurações › Sincronização, no aparelho conectado).");
          if (!criar) { app.refresh(); return; }
          r = await conectarNuvem(frase, { endpoint, dica, criar: true });
        }
        toast(r.acao === "baixou" ? "Conectado: dados baixados da nuvem." : r.acao === "subiu" ? "Conectado: dados enviados para a nuvem." : "Conectado e sincronizado.", "ok");
      } catch (e) { toast("Não foi possível conectar: " + e.message, "erro"); }
      app.refresh();
    },
    "ajuda-senha": () => abrirAjudaSenha(),
    // Olho do CAMPO onde a senha é digitada (antes de conectar) — mesmo padrão do onboarding.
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
    // "Ver senha" DEPOIS de já conectado (revela a frase guardada neste aparelho, com botão
    // de copiar) — feature diferente do olho acima, que é só do campo de digitação.
    "nuvem-ver-senha": () => { senhaVisivel = !senhaVisivel; app.refresh(); },
    "nuvem-ver-codigo": () => { codigoVisivel = !codigoVisivel; app.refresh(); },
    "nuvem-copiar-codigo": async () => {
      const c = codigoDoCofre();
      if (!c) return;
      try { await navigator.clipboard.writeText(c); toast("Código copiado.", "ok"); }
      catch (_) { toast("Não consegui copiar: use Ver código e copie manualmente.", "erro"); }
    },
    "nuvem-fechar-antigo": async () => {
      const ok = await confirmar("Fechar o endereço antigo do cofre? Antes, confira que TODOS os seus aparelhos estão na versão 0.9.4 ou mais nova e sincronizaram uma vez. Depois disso, um aparelho novo só entra no cofre com a senha E o código do cofre (copie-o antes). Os aparelhos já conectados continuam funcionando normalmente.");
      if (!ok) return;
      try { await fecharEnderecoAntigo(); toast("Endereço antigo fechado: o cofre só é encontrado com o código.", "ok"); }
      catch (e) { toast("Não fechei: " + e.message, "erro"); }
      app.refresh();
    },
    "nuvem-copiar-senha": async () => {
      const frase = (store.get().config.syncNuvem || {}).frase || "";
      if (!frase) return;
      try { await navigator.clipboard.writeText(frase); toast("Senha copiada.", "ok"); }
      catch (_) { toast("Não consegui copiar: selecione e copie manualmente.", "erro"); }
    },
    "nuvem-agora": async () => {
      toast("Sincronizando…");
      try {
        const r = await sincronizarNuvem({ motivo: "manual" });
        toast(r.acao === "baixou" ? "Dados atualizados da nuvem." : r.acao === "subiu" ? "Dados enviados para a nuvem." : "Já estava sincronizado.", "ok");
      } catch (e) { toast("Falha ao sincronizar: " + e.message, "erro"); }
      app.refresh();
    },
    "nuvem-desconectar": async () => {
      senhaVisivel = false;
      // Num aparelho com conteúdo sob demanda, desconectar não é neutro: os materiais cujo
      // texto só existe no cofre ficam sem caminho de volta — a lista continua lá, mas nada
      // do que dependa do conteúdo funciona. Dizer isso é o mínimo antes de desconectar.
      const semConteudo = store.materiaisSemConteudoLocal();
      const aviso = semConteudo.length
        ? ` ATENÇÃO: ${semConteudo.length} ${semConteudo.length === 1 ? "material tem o texto" : "materiais têm o texto"} só no cofre e ${semConteudo.length === 1 ? "ficará inacessível" : "ficarão inacessíveis"} neste aparelho (gerar, buscar e reler a partir deles deixa de funcionar) até você reconectar. Se quiser, cancele e use Baixar tudo em Materiais antes.`
        : "";
      const ok = await confirmar("Desconectar a sincronização neste aparelho? A senha será esquecida aqui (os seus dados locais continuam intactos)." + aviso);
      if (!ok) return;
      await desconectarNuvem(); toast("Sincronização desconectada neste aparelho."); app.refresh();
    },
    "conflito-manter": (el) => { store.resolverConflitoSync(el.getAttribute("data-id"), false); toast("Mantida a versão em uso.", "ok"); app.refresh(); },
    "conflito-outra": async (el) => {
      const r = store.resolverConflitoSync(el.getAttribute("data-id"), true);
      toast(r === "sumiu" ? "Esse item não existe mais; o conflito foi encerrado." : "Pronto: a outra versão está em uso.", "ok");
      app.refresh();
    },
    "backups-listar": async () => {
      // A lista fica no MÓDULO: esta tela é redesenhada a cada sincronização automática, e uma
      // lista montada direto no DOM sumiria no redesenho seguinte.
      backupsSync = await listarBackupsConflito();
      app.refresh();
    },
    "backup-restaurar": async (el) => {
      const item = (backupsSync || []).find((x) => x.chave === el.getAttribute("data-chave"));
      const desfaz = !!(item && item.resumo && item.resumo.tipo === "pre-restauracao");
      const ok = await confirmar(desfaz
        ? "Desfazer a restauração de backup? Os dados voltam a ser EXATAMENTE os desta cópia (tirada antes daquela restauração), inclusive o texto dos materiais; o que foi feito depois dela se perde. Uma cópia do estado atual é guardada antes; se não puder ser guardada, nada muda."
        : "Restaurar esta cópia? Ela será JUNTADA aos dados de hoje: o que só existe na cópia volta, e nada do que existe hoje é apagado. Uma cópia do estado atual é guardada antes.", desfaz ? { ok: "Desfazer a restauração" } : undefined);
      if (!ok) return;
      try {
        const r = await restaurarBackupConflito(el.getAttribute("data-chave"));
        backupsSync = null; // a restauração guardou uma cópia nova: a lista mudou
        toast(r.desfez ? "Restauração desfeita: os dados voltaram a ser os da cópia." : !r.mudou ? "Nada a restaurar: tudo o que há na cópia já está aqui." : "Cópia restaurada." + (r.conflitos ? ` ${r.conflitos} ponto(s) para você decidir.` : ""), "ok");
      } catch (e) { toast("Falha ao restaurar: " + e.message, "erro"); }
      app.refresh();
    },
    "nuvem-manter-local": async () => {
      toast("Enviando os dados deste aparelho para a nuvem…");
      try { await resolverPendenciaNuvem("local"); toast("Mantidos os dados deste aparelho (enviados à nuvem).", "ok"); }
      catch (e) { toast("Falha: " + e.message, "erro"); }
      app.refresh();
    },
    "nuvem-usar-nuvem": async () => {
      const ok = await confirmar("Isto vai SUBSTITUIR os dados deste aparelho pelos da nuvem. Uma cópia de segurança dos atuais será guardada. Continuar?");
      if (!ok) return;
      try { await resolverPendenciaNuvem("nuvem"); toast("Aplicados os dados da nuvem.", "ok"); }
      catch (e) { toast("Falha: " + e.message, "erro"); }
      app.refresh();
    },
    "gerar-diagnostico": async () => {
      // Celular: abre a folha de compartilhamento do sistema com o arquivo pronto (WhatsApp,
      // e-mail, o que o usuário quiser) em vez de baixar e mandar procurar na pasta.
      if (await compartilharRelatorio(store)) return toast("Diagnóstico compartilhado. Envie para " + EMAIL_SUPORTE + ".", "ok");
      const nome = baixarRelatorio(store);
      const v = await escolher(
        `Diagnóstico salvo (${nome}). Anexe esse arquivo num e-mail e envie para ${EMAIL_SUPORTE} que a gente analisa.`,
        [
          { label: "Abrir e-mail agora", value: "email", cls: "btn-primary" },
          { label: "Fechar", value: "fechar" },
        ]
      );
      if (v === "email") {
        const assunto = encodeURIComponent("Problema: Mentor Concurso (diagnóstico anexo)");
        const corpo = encodeURIComponent(
          "Descreva o que aconteceu e ANEXE o arquivo de diagnóstico que o app acabou de salvar.\n\n: O que você estava fazendo?\n: O que aconteceu?\n"
        );
        window.location.href = `mailto:${EMAIL_SUPORTE}?subject=${assunto}&body=${corpo}`;
      }
    },
    "set-paleta": (el) => {
      store.setConfig({ paletaCores: el.getAttribute("data-paleta") });
    },
    "set-tema": (el) => {
      store.setConfig({ tema: el.getAttribute("data-tema") });
    },
    // Frase-senha sorteada com aleatoriedade do sistema. Preenche o campo e o REVELA: uma senha
    // que o usuário não consegue ler é uma senha que ele não anota nem memoriza, e aqui não há
    // recuperação possível.
    "sugerir-frase": () => {
      const campo = root.querySelector("#nuvem-frase");
      if (!campo) return;
      campo.value = sugerirFraseSenha();
      campo.type = "text";
      campo.focus();
      campo.select();
      toast("Frase sugerida. Guarde-a agora: sem ela não há como recuperar o cofre.", "ok");
    },
    // Único caminho para APAGAR uma chave, já que o campo em branco significa "manter".
    "limpar-chave": async (el) => {
      const alvo = el.getAttribute("data-alvo");
      const c = CHAVES_IA.find((x) => x.campo === alvo) || CHAVES_IA[0];
      const efeito = alvo === "iaKey" ? "A IA para de funcionar até você colar outra." : "O Mentor deixa de usá-la quando as outras chegarem ao limite.";
      if (!(await confirmar(`Remover a ${c.nome}? ${efeito}`))) return;
      store.setConfig({ [alvo]: "" });
      toast(`${c.nome[0].toUpperCase() + c.nome.slice(1)} removida.`);
      app.refresh();
    },
    "adicionar-pasta-materiais": async () => {
      const pasta = await store.adicionarRaizMateriais();
      if (!pasta) return;
      ultimoReencontro = null;
      toast("Pasta adicionada neste computador.", "ok");
      app.refresh();
    },
    "usar-opcao-pdf": (el) => {
      const m = ultimoReencontro && ultimoReencontro.ambiguos[Number(el.getAttribute("data-i"))];
      const c = m && m.opcoes[Number(el.getAttribute("data-j"))];
      if (!m || !c) return;
      store.escolherOpcaoPdfLocal(m.id, c);
      ultimoReencontro.ambiguos = ultimoReencontro.ambiguos.filter((x) => x.id !== m.id);
      toast("Arquivo vinculado neste computador.", "ok");
      app.refresh();
    },
    "remover-pasta-materiais": (el) => {
      store.removerRaizMateriais(el.getAttribute("data-pasta"));
      ultimoReencontro = null;
      app.refresh();
    },
    "reencontrar-pdfs": async (el) => {
      el.disabled = true;
      const alvo = root.querySelector("#cfg-pdfs-resultado");
      if (alvo) alvo.innerHTML = `<span class="mini-spin"></span> Procurando nas pastas…`;
      let r;
      try { r = await store.reencontrarPdfsLocais({ aoProgresso: (f) => { if (alvo && f < 1) alvo.innerHTML = `<span class="mini-spin"></span> Procurando nas pastas… ${Math.round(f * 100)}%`; } }); } catch (e) { el.disabled = false; if (alvo) alvo.textContent = "Não consegui varrer as pastas: " + String((e && e.message) || e); return; }
      const partes = [];
      partes.push(r.achados ? `Achei <b>${r.achados}</b> ${r.achados === 1 ? "PDF" : "PDFs"} a mais.` : "Nenhum PDF novo foi achado.");
      if (r.ambiguos.length) partes.push(`${r.ambiguos.length} ${r.ambiguos.length === 1 ? "tem" : "têm"} mais de um arquivo possível e não escolhi sozinho: escolha abaixo.`);
      if (r.faltam.length) partes.push(`${r.faltam.length} não ${r.faltam.length === 1 ? "foi encontrado" : "foram encontrados"} nestas pastas. Se os arquivos estão em outra pasta, ou com outro nome, adicione a pasta ou vincule o arquivo no menu do material.`);
      if (r.truncadas && r.truncadas.length) partes.push(`A pasta ${esc(r.truncadas[0])} é muito grande e a busca parou antes do fim: indique uma pasta mais específica.`);
      if (r.pastasComErro && r.pastasComErro.length) partes.push(`${r.pastasComErro.length === 1 ? "A pasta" : "As pastas"} ${r.pastasComErro.map((x) => esc(x)).join(", ")} ${r.pastasComErro.length === 1 ? "não está acessível" : "não estão acessíveis"} agora (disco desligado ou pasta movida).`);
      ultimoReencontro = { texto: partes.join(" "), ambiguos: r.ambiguos };
      app.refresh();
    },
    "salvar-ia": () => {
      store.setConfig({
        iaProvider: valorDe("#cfg-ia"),
        // Campo vazio = MANTER a chave salva (ela não é renderizada no HTML, então "vazio" não
        // significa "o usuário apagou"). Para apagar existe o botão "remover a chave salva".
        ...chaveOuMantem("#cfg-key", "iaKey"),
        ...chaveOuMantem("#cfg-key2", "iaKeyReserva"),
        ...chaveOuMantem("#cfg-key3", "iaKeyTerceira"),
        ...notasDasChaves(),
        iaModelo: valorDe("#cfg-modelo"),
      });
      const conectada = store.iaDisponivel();
      toast(conectada ? "IA conectada" : "Configuração de IA salva.");
      app.refresh();
    },
    "testar-ia": async (el) => {
      // Usa os valores atuais do formulário (sem precisar salvar antes).
      const cfgTeste = {
        iaProvider: valorDe("#cfg-ia"),
        iaKey: chaveEmUso("#cfg-key", "iaKey"), // testar sem redigitar usa a chave já salva
        iaModelo: valorDe("#cfg-modelo"),
      };
      const msg = root.querySelector("#ia-msg");
      const setMsg = (html, cor) => { if (msg) { msg.innerHTML = html; msg.style.color = cor || ""; } };
      if (!cfgTeste.iaKey.trim()) { setMsg("Cole a chave de API antes de testar.", "var(--danger)"); return; }
      el.disabled = true;
      const txtOrig = el.textContent;
      el.textContent = "Testando...";
      setMsg("Testando a conexão...");
      try {
        const { ok, modelo } = await testarConexao(cfgTeste);
        if (ok) {
          setMsg(` Conexão OK: respondeu o <b>${esc(nomeModelo(modelo) || "Gemini")}</b>. Toque em <b>Salvar IA</b> para ativar.`, "var(--success)");
        } else {
          setMsg("Conectou, mas a resposta foi inesperada.", "var(--danger)");
        }
      } catch (e) {
        setMsg(`${icone("x")} ` + esc(humanizarErroIA(e)), "var(--danger)");
      } finally {
        el.disabled = false;
        el.textContent = txtOrig;
      }
    },
    "testar-alarme": () => {
      const v = valorDe("#cfg-alarme") || "longo";
      setEstiloAlarme(v);
      tocarAlarmeTeste();
    },
    "add-atalho": () => {
      const nome = root.querySelector("#atl-nome").value.trim();
      const tipo = valorDe("#atl-tipo") || "tela";
      const alvo = valorDe("#atl-alvo");
      const icone = root.querySelector("#atl-icone").value.trim() || "star";
      if (!nome) return toast("Dê um nome ao atalho.", "erro");
      if (!alvo) return toast("Escolha o destino.", "erro");
      // Atalhos sempre aparecem na barra lateral (a opção "Hoje" foi removida).
      store.addAtalho({ nome, tipo, alvo, icone, naNav: true, noHoje: false });
      toast("Atalho criado.");
    },
    "del-atalho": (el) => store.removerAtalho(el.getAttribute("data-id")),
    "atl-up": (el) => store.moverAtalho(el.getAttribute("data-id"), -1),
    "atl-down": (el) => store.moverAtalho(el.getAttribute("data-id"), 1),
    "nav-up": (el) => moverNav(store, el.getAttribute("data-id"), -1),
    "nav-down": (el) => moverNav(store, el.getAttribute("data-id"), 1),
    "atl-emoji": (el) => {
      const inp = root.querySelector("#atl-icone");
      if (inp) inp.value = el.getAttribute("data-emoji");
      // Destaca o ícone escolhido na paleta (sem re-render).
      root.querySelectorAll(".ico-btn.sel").forEach((b) => b.classList.remove("sel"));
      el.classList.add("sel");
    },
    "exportar-completo": async () => {
      // Num aparelho que só tem o esqueleto (conteúdo sob demanda), "backup completo" seria um
      // arquivo com os materiais VAZIOS — e importá-lo no computador que tem tudo apagaria a
      // biblioteca, porque importar substitui. Melhor avisar e deixar a escolha explícita.
      const semConteudo = store.materiaisSemConteudoLocal();
      if (semConteudo.length) {
        const ok = await confirmar(
          `${semConteudo.length} ${semConteudo.length === 1 ? "material ainda não foi baixado" : "materiais ainda não foram baixados"} neste aparelho. O texto deles está no seu cofre. ` +
          `Este backup sairia SEM esse conteúdo, e importá-lo em outro aparelho substituiria a biblioteca de lá pela versão vazia. Gerar assim mesmo?`
        );
        if (!ok) return;
      }
      exportarJSON(store.snapshotExport(true), semConteudo.length ? "parcial" : "completo");
    },
    "exportar-compartilhavel": () => exportarJSON(store.snapshotExport(false), "compartilhavel"),
    reset: async () => {
      // O aviso precisa dizer o que NÃO é óbvio: que a sincronização é desconectada (e não
      // propagada — o cofre e os outros aparelhos ficam com os dados antigos até alguém
      // reconectar) e que a conexão com a IA e o tema são preservados.
      const conectado = !!(store.get().config?.syncNuvem?.conectado);
      const partes = ["Isso apaga TODOS os dados de estudo: concurso, edital, tópicos, materiais, questões e flashcards."];
      if (conectado) {
        partes.push(
          "Este aparelho também SAI da sincronização. O cofre e os outros aparelhos continuam com os dados de agora: para o começo do zero valer neles, reconecte depois com a mesma senha."
        );
      }
      partes.push("A conexão com a IA e o tema são mantidos.");
      partes.push("Tem certeza?");
      if (await confirmar(partes.join("\n\n"))) {
        await store.resetTudo();
        toast("Dados apagados. Recomeçando o onboarding.");
      }
    },
  });

  // Ao trocar o provedor, PERSISTE a escolha (e o que já foi digitado) antes de
  // re-renderizar. Sem isto, o re-render relê a config salva (offline) e o select
  // "voltava" para Offline, impedindo a seleção.
  // Atalhos: o destino depende do tipo escolhido.
  // Checkboxes "não definida": desabilitam (e zeram) os campos correspondentes.
  const ligarNaoDef = (chkSel, inputSels, vazio) => {
    root.querySelector(chkSel)?.addEventListener("change", (e) => {
      inputSels.forEach((s) => {
        const el = root.querySelector(s);
        if (el) {
          el.disabled = e.target.checked;
          if (e.target.checked) { if (el.hasAttribute("data-valor")) pintarEscolha(el, "", ""); else el.value = vazio; }
        }
      });
    });
  };
  ligarNaoDef("#cfg-prova-pre", ["#cfg-prova"], "");
  ligarNaoDef("#cfg-meta-pre", ["#cfg-meta-dia-h", "#cfg-meta-dia-m", "#cfg-meta-sem-h", "#cfg-meta-sem-m", "#cfg-meta-mes-h", "#cfg-meta-mes-m"], "0");

  // ---------- Autosave (metas/prova, alarme, semáforo e concurso salvam on-change) ----------
  // setConfig() re-renderiza o app; quando o save dispara com o usuário ainda digitando,
  // preserva o foco, o valor bruto e o cursor do campo ativo através do re-render.
  const salvarPreservandoFoco = (fn) => {
    const ativo = document.activeElement;
    let guarda = null;
    if (ativo && root.contains(ativo) && ativo.id) {
      let caret = null;
      try { caret = typeof ativo.selectionStart === "number" ? ativo.selectionStart : null; } catch { /* type=number/date não expõe seleção */ }
      guarda = {
        id: ativo.id,
        // Só campos de texto recuperam o valor bruto digitado (preserva espaço no fim, etc.).
        // Nos numéricos o re-render já mostra o valor normalizado salvo (ex.: 90min -> 1h30).
        valor: ativo.tagName === "INPUT" && ativo.type === "text" ? ativo.value : null,
        caret,
      };
    }
    fn();
    if (!guarda) return;
    // O re-render acontece num microtask (agendarEmit do store); o timeout roda depois dele.
    setTimeout(() => {
      const el = document.getElementById(guarda.id);
      if (!el) return;
      el.focus();
      if (guarda.valor != null) el.value = guarda.valor;
      try { if (guarda.caret != null && typeof el.setSelectionRange === "function") el.setSelectionRange(guarda.caret, guarda.caret); } catch { /* idem */ }
    }, 0);
  };
  const debounce = (fn, ms) => {
    let t = null;
    return () => { clearTimeout(t); t = setTimeout(fn, ms); };
  };

  // Regra de aprovação + grupos das disciplinas: mesmo autosave dos demais campos.
  const salvarRegra = () => {
    const g = root.querySelector("#cfg-min-grupo");
    if (!g) return; // a tela mudou antes do debounce disparar
    // O mapa vai INTEIRO: campo esvaziado precisa chegar como "" para o store apagar a
    // exceção daquele grupo e ele voltar a seguir o padrão.
    const porGrupo = {};
    root.querySelectorAll("[data-min-grupo]").forEach((el) => {
      porGrupo[el.getAttribute("data-min-grupo")] = el.value;
    });
    const pesos = {};
    root.querySelectorAll("[data-peso-grupo]").forEach((el) => {
      pesos[el.getAttribute("data-peso-grupo")] = el.value;
    });
    salvarPreservandoFoco(() => {
      store.setRegraAprovacao({
        minGrupo: g.value,
        minGeral: root.querySelector("#cfg-min-geral")?.value,
        minAmostra: root.querySelector("#cfg-min-amostra")?.value,
        minPorGrupo: porGrupo,
        pesoPorGrupo: pesos,
      });
      toast("Salvo.");
    });
  };
  root.querySelector("#cfg-regra-det")?.addEventListener("toggle", (e) => { regraAberta = e.target.open; });
  const salvarRegraDeb = debounce(salvarRegra, 600);
  root
    .querySelectorAll("#cfg-min-grupo, #cfg-min-geral, #cfg-min-amostra, [data-min-grupo], [data-peso-grupo]")
    .forEach((el) => el.addEventListener("input", salvarRegraDeb));
  root.querySelectorAll("[data-grupo-disc]").forEach((el) => {
    el.addEventListener(
      "input",
      debounce(() => salvarPreservandoFoco(() => store.setGrupoDisciplina(el.getAttribute("data-grupo-disc"), el.value)), 600)
    );
  });

  // Metas e prova: mesma lógica de parse (h/min -> minutos; NaN vira 0) do antigo "Salvar metas/prova".
  const salvarMetas = () => {
    if (!root.querySelector("#cfg-meta-pre")) return; // a tela mudou antes do debounce disparar
    const hm = (base) => {
      const h = Math.max(0, parseInt(root.querySelector(`#${base}-h`)?.value, 10) || 0);
      const m = Math.max(0, parseInt(root.querySelector(`#${base}-m`)?.value, 10) || 0);
      return h * 60 + m;
    };
    const metaPre = root.querySelector("#cfg-meta-pre").checked;
    const patch = {
      dataProva: root.querySelector("#cfg-prova-pre").checked ? null : (valorDe("#cfg-prova") || null),
      metaDiariaMin: metaPre ? 0 : hm("cfg-meta-dia"),
      metaSemanalMin: metaPre ? 0 : hm("cfg-meta-sem"),
      metaMensalMin: metaPre ? 0 : hm("cfg-meta-mes"),
    };
    // Disponibilidade diária = meta diária (mesmo conceito); alimenta o Mentor.
    patch.dispDiariaMin = patch.metaDiariaMin;
    const atual = store.get().config;
    if (
      patch.dataProva === (atual.dataProva || null) &&
      patch.metaDiariaMin === (atual.metaDiariaMin || 0) &&
      patch.metaSemanalMin === (atual.metaSemanalMin || 0) &&
      patch.metaMensalMin === (atual.metaMensalMin || 0)
    ) return; // nada mudou (evita re-render e toast à toa)
    salvarPreservandoFoco(() => {
      store.setConfig(patch);
      toast("Salvo.");
    });
  };
  const salvarMetasDeb = debounce(salvarMetas, 500);
  ["cfg-meta-dia", "cfg-meta-sem", "cfg-meta-mes"].forEach((base) =>
    ["-h", "-m"].forEach((suf) => root.querySelector(`#${base}${suf}`)?.addEventListener("input", salvarMetasDeb))
  );
  // Checkboxes "sem data/meta": MARCAR limpa e salva na hora (o ligarNaoDef acima já zerou os
  // campos). DESMARCAR não salva nada (os dados continuam vazios): só libera os campos, e o
  // save acontece quando o usuário preencher a data/meta.
  const aoMudarPre = (e) => { if (e.target.checked) salvarMetas(); };
  root.querySelector("#cfg-prova-pre")?.addEventListener("change", aoMudarPre);
  root.querySelector("#cfg-meta-pre")?.addEventListener("change", aoMudarPre);


  // Semáforo: mesma validação do antigo "Salvar limites" (NaN -> padrão, clamp 0-100,
  // "ruim" < "bom"). No meio da digitação (debounce), campo vazio só espera; no blur
  // (change), aplica o padrão como o handler antigo fazia.
  const salvarPerf = (aoSair) => {
    const inpRuim = root.querySelector("#cfg-perf-ruim");
    const inpBom = root.querySelector("#cfg-perf-bom");
    if (!inpRuim || !inpBom) return;
    let ruim = parseInt(inpRuim.value, 10);
    let bom = parseInt(inpBom.value, 10);
    if ((isNaN(ruim) || isNaN(bom)) && !aoSair) return;
    if (isNaN(ruim)) ruim = 60;
    if (isNaN(bom)) bom = 80;
    ruim = Math.max(0, Math.min(100, ruim));
    bom = Math.max(0, Math.min(100, bom));
    if (ruim >= bom) return toast('O limite "ruim" deve ser menor que o "bom".', "erro");
    const atual = store.get().config;
    if (ruim === Number(atual.perfRuim ?? 60) && bom === Number(atual.perfBom ?? 80)) return; // nada mudou
    salvarPreservandoFoco(() => {
      store.setConfig({ perfRuim: ruim, perfBom: bom });
      toast("Salvo.");
    });
  };
  const salvarPerfDeb = debounce(() => salvarPerf(false), 500);
  ["#cfg-perf-ruim", "#cfg-perf-bom"].forEach((sel) => {
    const el = root.querySelector(sel);
    el?.addEventListener("input", salvarPerfDeb);
    el?.addEventListener("change", () => salvarPerf(true));
  });

  root.querySelectorAll("[data-bv]").forEach((el) =>
    el.addEventListener("change", () => store.setBotaoOculto(el.getAttribute("data-bv"), !el.checked))
  );

  // Dias de estudo: cada toggle marca/desmarca o dia como folga (mesmo dado do Planejamento).
  root.querySelectorAll("[data-dia-estudo]").forEach((el) =>
    el.addEventListener("change", () => {
      store.toggleDiaFolga(el.getAttribute("data-dia-estudo"));
      toast(el.checked ? "Dia marcado como estudo." : "Dia marcado como folga.");
      app.refresh();
    })
  );

  // Importar backup JSON (substitui tudo, com confirmação).
  const importEl = root.querySelector("#cfg-import");
  if (importEl) ligarDropZone(importEl);
  importEl?.addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const texto = await f.text();
      const obj = JSON.parse(texto);
      // v0.24e/f: restauração que APAGA ou REVERTE dados atuais diz o quê e quantos (inclusive o
      // que volta a uma versão anterior e listas sem id), que a remoção vai aos aparelhos
      // sincronizados, e deixa cancelar (o foco começa em Cancelar). Ao confirmar, a cópia de
      // segurança é OBRIGATÓRIA: se não for gravada e conferida, nada é substituído.
      const atualJSON = JSON.parse(JSON.stringify(store.get()));
      const an = analisarRestauracao(atualJSON, obj);
      if (an.perda) {
        const total = an.removidos.reduce((a, x) => a + x.quantidade, 0);
        const li = (x, verbo) => `<li><b>${x.quantidade} ${esc(x.nome || x.caminho)}</b>${verbo ? ` ${verbo}` : ""}${x.exemplos && x.exemplos.length ? `<span class="muted small">: ${x.exemplos.map(esc).join("; ")}${x.quantidade > x.exemplos.length ? "…" : ""}</span>` : ""}</li>`;
        const sinc = !!(estadoSyncNuvem() || {}).conectado;
        const lista = `${an.removidos.length ? `<p class="small rest-sub">Some:</p><ul class="rest-perda">${an.removidos.map((x) => li(x)).join("")}</ul>` : ""}
          ${an.revertidos.length ? `<p class="small rest-sub">Volta a uma versão anterior (o que foi editado depois se perde):</p><ul class="rest-perda">${an.revertidos.map((x) => li(x)).join("")}</ul>` : ""}
          ${an.semId.length ? `<p class="small rest-sub">Listas que perdem entradas:</p><ul class="rest-perda">${an.semId.map((x) => `<li><b>${x.quantidade}</b> em ${esc(x.caminho)}</li>`).join("")}</ul>` : ""}
          ${an.campos.length ? `<p class="small rest-sub">Também são substituídos: ${an.campos.slice(0, 8).map(esc).join("; ")}${an.campos.length > 8 ? "…" : ""}.</p>` : ""}
          <p class="small rest-aviso">${sinc ? "Este aparelho sincroniza: quando ele sincronizar de novo, essas remoções e versões antigas vão <b>também para os outros aparelhos</b>. Se o backup for de antes de ligar a sincronização, ela fica desligada depois de restaurar, e a remoção vai para os outros aparelhos quando você reconectar." : "A sincronização está desligada neste aparelho: a mudança fica só aqui (se você ligar a sincronização depois, ela vai para os outros aparelhos)."} Antes de restaurar, o app grava e confere uma cópia do estado atual (com o texto dos materiais que sumiriam); se não conseguir, não restaura.</p>`;
        const msg = total ? `Este backup é mais antigo ou diferente: restaurá-lo APAGA ${total} ${total === 1 ? "item que existe hoje" : "itens que existem hoje"} e não estão nele.` : "Este backup é mais antigo ou diferente: restaurá-lo faz dados atuais voltarem a uma versão anterior.";
        const confirmou = await confirmar(msg, { ok: "Restaurar e substituir", detalheHTML: lista });
        if (!confirmou) { e.target.value = ""; toast("Restauração cancelada: nada foi alterado."); return; }
        // Cópia obrigatória e conferida do estado de agora, com o texto dos materiais que a
        // restauração apagaria ou reverteria (ver montarCopiaProtegida em sync.js).
        for (;;) {
          try {
            const cp = montarCopiaProtegida(store.get(), obj, dispositivoId());
            await guardarCopiaObrigatoria(cp.snap, { lado: "antes de restaurar um backup", tipo: "pre-restauracao", docsComConteudo: cp.docsComConteudo });
            break;
          } catch (errCopia) {
            const motivo = String((errCopia && (errCopia.name === "QuotaExceededError" ? "sem espaço no aparelho" : errCopia.message)) || errCopia || "erro desconhecido");
            const tentar = await confirmar(`Não consegui gravar a cópia de segurança do estado atual (${motivo}). A restauração foi interrompida: NADA foi substituído, aqui nem na nuvem. Libere espaço ou confira as permissões do navegador e tente de novo.`, { ok: "Tentar de novo", perigo: false });
            if (!tentar) { e.target.value = ""; toast("Restauração cancelada: nada foi alterado.", "erro"); return; }
          }
        }
      } else if (!(await confirmar("Importar este backup SUBSTITUI todos os dados atuais. Continuar?"))) {
        e.target.value = "";
        return;
      }
      // Guarda de perda por importação: o backup pode ter sido gerado num aparelho que só tinha
      // o esqueleto (conteúdo sob demanda) ou ser um "compartilhável" (sem materiais). Nos dois
      // casos ele traz muito menos TEXTO que o estado atual — e importar substitui. A guarda é a
      // mesma ideia do sync (encolheriaTexto), aqui aplicada à importação manual.
      const textoAtual = pesoTexto(store.get());
      const textoBackup = pesoTexto(obj);
      if (encolheriaTexto(textoAtual, textoBackup)) {
        const mil = (n) => Math.round(n / 1000).toLocaleString("pt-BR");
        const ok2 = await confirmar(
          `Atenção: este backup tem MUITO menos conteúdo de material que o app tem agora ` +
          `(${mil(textoBackup)} mil caracteres contra ${mil(textoAtual)} mil). ` +
          `Isso acontece com backup "compartilhável" ou feito num aparelho que ainda não baixou os materiais. ` +
          `Importar assim vai substituir a biblioteca atual pela versão menor. Tem certeza?`
        );
        if (!ok2) { e.target.value = ""; return; }
      }
      await store.importarBackup(obj);
      toast("Backup importado com sucesso.");
    } catch (err) {
      toast("Falha ao importar: " + err.message, "erro");
    } finally {
      e.target.value = "";
    }
  });

}

// Emojis sugeridos para os atalhos (clique para preencher; ou digite o seu).
// Ícones de atalho = nomes Lucide (renderizados por icone()), coerentes com a barra lateral.
// (Antes era uma paleta de emojis coloridos que destoava dos ícones Lucide da navegação.)
const ICONES_ATALHO = ["star", "book-open", "pencil-line", "scroll-text", "scale", "file-text", "layers", "square-pen", "repeat-2", "flag", "target", "calendar-days", "refresh-cw", "lightbulb", "trending-up", "landmark", "clipboard-list", "clock-3"];

// Dias da semana (0=Dom ... 6=Sáb), coerente com store.diaEhFolga/toggleDiaFolga.
const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

// Move o botão para cima/baixo DENTRO do seu grupo (troca com o vizinho do mesmo grupo).
function moverNav(store, id, dir) {
  const ordem = ordemNavEfetiva(store.get().config.ordemNav);
  const grupoDe = (x) => (NAV_ITENS.find((it) => it.id === x) || {}).grupo;
  const g = grupoDe(id);
  const mesmos = ordem.filter((x) => grupoDe(x) === g); // itens do mesmo grupo, na ordem atual
  const pos = mesmos.indexOf(id);
  const alvo = mesmos[pos + dir];
  if (!alvo) return;
  const i = ordem.indexOf(id);
  const j = ordem.indexOf(alvo);
  [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
  store.setOrdemNav(ordem);
}

function rotaInfo(id) {
  return NAV_ITENS.find((x) => x.id === id);
}
function botaoLinha(it, opts = {}) {
  if (!it) return "";
  const { fixo, i, total, oculto } = opts;
  return `<div class="botao-linha ${fixo ? "bl-fixo" : ""}">
    <span class="bl-nome">${icone(it.icone)} ${esc(it.label)}${fixo ? ' <span class="muted small">(fixo)</span>' : ""}</span>
    <span class="spacer"></span>
    ${
      fixo
        ? ""
        : `<label class="inline small" title="Mostrar na barra"><input type="checkbox" data-bv="${it.id}" ${oculto ? "" : "checked"} /> visível</label>
           <button class="lnk" data-action="nav-up" data-id="${it.id}" ${i === 0 ? "disabled" : ""} data-tip="Subir" data-tip-pos="cima-dir">${icone("chevron-up")}</button>
           <button class="lnk" data-action="nav-down" data-id="${it.id}" ${i === total - 1 ? "disabled" : ""} data-tip="Descer" data-tip-pos="cima-dir">${icone("chevron-down")}</button>`
    }
  </div>`;
}

// Campo de tempo em horas + minutos (coerente com fmtMin do resto do app).
// Armazena/lê em minutos totais; idBase gera os ids "<idBase>-h" e "<idBase>-m".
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

// "8:00", "08:00", "0800", "8h30" -> "08:00"; inválido -> "".
function normHora(v) {
  const m = String(v || "").trim().match(/^(\d{1,2})\s*[:hH]?\s*(\d{2})$/);
  if (!m) return "";
  const h = +m[1], mi = +m[2];
  return h > 23 || mi > 59 ? "" : String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0");
}

function rotuloTipo(t) {
  return t === "disciplina" ? "disciplina" : t === "topico" ? "tópico" : t === "questoes" ? "questões" : t === "simulado" ? "simulado" : "tela";
}

// Opções de destino do atalho conforme o tipo: [{ label, value }].
function alvoOpcoes(tipo, st) {
  // Simulado: o usuário escolhe abrir o simulado de Questões (MC) ou de Questões Certo/Errado.
  if (tipo === "simulado") return [{ label: "Simulado · Questões (múltipla escolha)", value: "pratica" }, { label: "Simulado · Questões Certo/Errado", value: "pratica-ce" }];
  if (tipo === "disciplina") return st.disciplinas.map((d) => ({ label: d.nome, value: d.id }));
  if (tipo === "topico" || tipo === "questoes")
    return st.topicos.map((t) => {
      const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
      return { label: (d ? d.nome + " · " : "") + t.nome, value: t.id };
    });
  return NAV_ITENS.map((it) => ({ label: it.label, value: it.id }));
}

function exportarJSON(state, sufixo) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mentor_concurso_backup${sufixo ? "_" + sufixo : ""}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(sufixo === "compartilhavel" ? "Backup compartilhável exportado (sem materiais)." : "Backup completo exportado (local).");
}

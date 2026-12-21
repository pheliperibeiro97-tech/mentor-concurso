// GERAR A PARTIR DE VÁRIAS FONTES (01/12/2026).
//
// O aluno marca materiais importados, resumos/notas, aulas transcritas e até arquivos soltos do
// computador, diz (se quiser) o FOCO — «prescrição e decadência» — e gera um resumo, questões,
// itens C/E, flashcards ou um mapa sobre aquilo, cruzando tudo.
//
// Por que não somar os textos: cada gerador da IA recebe no máximo alguns milhares de caracteres
// (6 mil nas questões). Somar três apostilas e mandar faria a IA ver só o começo da primeira.
// Aqui cada fonte vira TRECHOS; com foco, ficam os trechos que mais falam dele (pontuação por
// termos, todas as fontes representadas); sem foco, uma amostra proporcional de cada fonte.
// O resultado é um ESCOPO no mesmo formato de store.resolverEscopo, com `modo: "multi"` e
// `partes` (cada uma cabe num pedido à IA) — os geradores dividem a quantidade entre as partes.
import { MARCA, tirarConhecidas, separarPaginas, separarQuestoes, semMarcas, temTeoria, linhasDeHTML, teoriaDoDoc, erroSemTeoria, comFormulasTex } from "./questoes-reais.js";
import { semSumario, usosPorParte, pareceQuestao } from "./partes-material.js";
import { marcarComplementos } from "./complementos.js";
import { termosDoFoco, pontuar } from "./relevancia.js";
import { rotuloDocumento } from "./estrutura.js";
import { carregarTranscricao, transcricaoEmMemoria, trechosParaBusca, fmtTempo } from "./transcricao.js";
import { LIMITE_ESCOPO_INTEIRO_QUESTOES, sanitizarRotuloD5, MARCADOR_OMISSAO_TRECHO } from "./selecao-escopo.js";

// Lei seca e jurisprudência viram FONTES agrupadas (02/12/2026): a lei pela norma («CDC», «CF»),
// a jurisprudência pela edição (Informativo 911 do STJ, Jurisprudência em Teses 285) ou, sem
// edição, pela categoria e tribunal (Súmulas do STJ…). Cada dispositivo/tese vai com a referência.
function normaDe(ref) {
  const segs = String(ref || "").split(",").map((x) => x.trim()).filter(Boolean);
  for (let k = segs.length - 1; k >= 0; k--) {
    const x = segs[k];
    if (k < segs.length - 1 && /^(caput|§|par[áa]grafo\s*[úu]nico|par[áa]grafo|inc\.?|inciso|al[íi]nea|[ivxlcdm]+|[a-z])$/i.test(x)) continue;
    if (/^art/i.test(x)) continue;
    return x;
  }
  return "Lei seca";
}
function grupoJuris(i) {
  const trib = String(i.tribunal || "").toUpperCase() || "Tribunal";
  if (i.nInformativo && /teses/i.test(i.categoria || "")) return { chave: `jt-${i.nInformativo}`, titulo: `Jurisprudência em Teses ${i.nInformativo} (${trib})` };
  if (i.nInformativo) return { chave: `inf-${trib}-${i.nInformativo}`, titulo: `Informativo ${i.nInformativo} do ${trib}` };
  const cat = i.categoria || "Jurisprudência";
  return { chave: `cat-${trib}-${cat}`, titulo: `${cat} · ${trib}` };
}
function gruposDeIndicacoes(st) {
  const lei = new Map(), juris = new Map();
  for (const i of st.indicacoes || []) {
    if (!(i.texto || "").trim() || i.revogado) continue;
    if ((i.tipo || "lei") === "juris") {
      const g = grupoJuris(i);
      if (!juris.has(g.chave)) juris.set(g.chave, { titulo: g.titulo, itens: [] });
      juris.get(g.chave).itens.push(i);
    } else {
      const n = normaDe(i.referencia);
      if (!lei.has(n)) lei.set(n, { titulo: n, itens: [] });
      lei.get(n).itens.push(i);
    }
  }
  return { lei, juris };
}

const TAM_TRECHO = 3000; // caracteres por trecho (Onda 4, 5.4: eram 1.600)
export const ORCAMENTO = 96000; // total que segue para a IA (questões, flashcards, mapa). Onda 4 (5.4): eram 48.000
// v0.24l: o RESUMO leva TUDO o que foi marcado (sem amostra automática); o provedor resume em
// partes. Com foco, entram todos os trechos que falam dele.
export const ORCAMENTO_RESUMO = Infinity;
export const TAM_PARTE = 24000; // um pedido de questões/flashcards. Onda 4 (5.4): eram 6.000

const stripHTML = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- catálogo de fontes
// [{ id, tipo: "material"|"resumo"|"pagina"|"aula"|"lei"|"juris"|"flashcard"|"erro", titulo, sub, tamanho, topicoId }]
// v0.24: «resumo» = página do Caderno GERADA (IA ou organizada sem IA); «pagina» = página escrita
// por você (nota rápida, anotação). Os dois moram em st.resumos (nome antigo, ver ORIGENS_RESUMO).
export const ORIGENS_RESUMO = new Set(["ia", "ia-sintese", "compilado", "organizado"]);
export const ehResumoGerado = (r) => !!(r && r.origem && ORIGENS_RESUMO.has(r.origem.tipo));
const nomeTopicoDe = (st, id) => {
  const t = id ? (st.topicos || []).find((x) => x.id === id) : null;
  if (!t) return "Sem tópico";
  const d = (st.disciplinas || []).find((x) => x.id === t.disciplinaId);
  return d ? `${d.nome} · ${t.nome}` : t.nome;
};
// Erro do caderno: o tópico vem do erro manual ou da questão errada.
const topicoDoErro = (e) => e.topicoId || (e.questao && e.questao.topicoId) || null;
export function listarFontes(store) {
  const st = store.get();
  const out = [];
  for (const d of st.documentos || []) {
    const pend = store.conteudoPendente ? store.conteudoPendente(d) : false;
    const tam = Array.isArray(d.paginas) && d.paginas.length ? d.paginas.reduce((a, p) => a + (p.texto || "").length, 0) : (d.texto || "").length;
    if (!tam && !pend) continue;
    out.push({ id: "doc:" + d.id, tipo: "material", titulo: rotuloDocumento(st, d), sub: pend ? "no cofre (baixa ao gerar)" : `${Math.max(1, Math.round(tam / 1800))} pág.`, tamanho: tam, topicoId: d.topicoId || (d.topicoIds || [])[0] || null });
  }
  for (const r of st.resumos || []) {
    const t = stripHTML(r.conteudoHTML);
    if (t.length < 40) continue;
    const gerado = ehResumoGerado(r);
    out.push({ id: "res:" + r.id, tipo: gerado ? "resumo" : "pagina", titulo: r.titulo || (gerado ? "Resumo" : "Página"), sub: `${t.length.toLocaleString("pt-BR")} caracteres`, tamanho: t.length, topicoId: r.topicoId || null });
  }
  for (const g of st.gravacoes || []) {
    if (!g.transcricao || !g.transcricao.feitos) continue;
    out.push({ id: "aula:" + g.id, tipo: "aula", titulo: g.titulo || "Aula gravada", sub: "aula transcrita", tamanho: 0, topicoId: g.topicoId || null });
  }
  // v0.24: o que era «Compilar do acervo» agora é fonte como as outras: flashcards e caderno de
  // erros, um grupo por tópico (o id leva o tópico; «_» = sem tópico).
  const porTopico = (lista, top) => { const m = new Map(); for (const x of lista) { const k = top(x) || "_"; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
  for (const [k, arr] of porTopico(st.flashcards || [], (c) => c.topicoId)) out.push({ id: "fc:" + k, tipo: "flashcard", titulo: `Flashcards · ${nomeTopicoDe(st, k === "_" ? null : k)}`, sub: `${arr.length} ${arr.length === 1 ? "cartão" : "cartões"}`, tamanho: 0, topicoId: k === "_" ? null : k });
  const erros = store.cadernoErros ? store.cadernoErros() : [];
  for (const [k, arr] of porTopico(erros, topicoDoErro)) out.push({ id: "err:" + k, tipo: "erro", titulo: `Caderno de erros · ${nomeTopicoDe(st, k === "_" ? null : k)}`, sub: `${arr.length} ${arr.length === 1 ? "erro" : "erros"}`, tamanho: 0, topicoId: k === "_" ? null : k });
  const { lei, juris } = gruposDeIndicacoes(st);
  for (const [chave, g] of lei) out.push({ id: "lei:" + chave, tipo: "lei", titulo: g.titulo, sub: `${g.itens.length} dispositivo${g.itens.length > 1 ? "s" : ""}`, tamanho: 0, topicoIds: [...new Set(g.itens.map((i) => i.topicoId).filter(Boolean))] });
  for (const [chave, g] of juris) out.push({ id: "jur:" + chave, tipo: "juris", titulo: g.titulo, sub: `${g.itens.length} ${g.itens.length > 1 ? "teses/julgados" : "tese/julgado"}`, tamanho: 0, topicoIds: [...new Set(g.itens.map((i) => i.topicoId).filter(Boolean))] });
  return out;
}

// Fontes ligadas a um TÓPICO do edital (atalho «deste tópico»): materiais que o cobrem, resumos e
// notas dele, aulas vinculadas e grupos de lei/juris com dispositivos do tópico.
export function fontesDoTopico(store, topicoId) {
  if (!topicoId) return [];
  const st = store.get();
  const ids = new Set();
  for (const d of st.documentos || []) {
    const tops = [d.topicoId, ...(d.topicoIds || []), ...(((d.estrutura && d.estrutura.blocos) || []).map((b) => b.topicoId))].filter(Boolean);
    if (tops.includes(topicoId)) ids.add("doc:" + d.id);
  }
  for (const f of listarFontes(store)) {
    if (f.topicoId === topicoId || (f.topicoIds || []).includes(topicoId)) ids.add(f.id);
  }
  return [...ids];
}

// ---------------------------------------------------------------- texto em trechos
function fatiar(texto, rotuloBase, { numerar = true } = {}) {
  const t = String(texto || "").replace(/\r/g, "").trim();
  if (!t) return [];
  const out = [];
  const paras = t.split(/\n{2,}|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/);
  let atual = "";
  for (const p of paras) {
    if (atual && (atual + " " + p).length > TAM_TRECHO) { out.push(atual); atual = ""; }
    atual = atual ? atual + " " + p : p;
    while (atual.length > TAM_TRECHO * 1.5) { out.push(atual.slice(0, TAM_TRECHO)); atual = atual.slice(TAM_TRECHO); }
  }
  if (atual.trim()) out.push(atual);
  return out.map((x, i) => ({ rotulo: numerar && out.length > 1 ? `${rotuloBase} (parte ${i + 1})` : rotuloBase, texto: x.trim() }));
}

// Trechos de UMA fonte: [{ rotulo, texto }]. Baixa o material do cofre / a transcrição se preciso.
// `semQuestoes` (gerar questões e flashcards, regra D5): as questões de prova saem, com a MARCA no
// lugar; a limpeza é da fonte inteira, antes de fatiar.
// Etapa 3: `paraIA` (só quem monta prompt) leva as fórmulas desenhadas de um resumo em LaTeX.
export async function trechosDaFonte(store, fonte, arquivos = {}, { semQuestoes = false, paraIA = false } = {}) {
  const st = store.get();
  const [tipo, id] = [fonte.id.slice(0, fonte.id.indexOf(":")), fonte.id.slice(fonte.id.indexOf(":") + 1)];
  if (tipo === "doc") {
    let d = (st.documentos || []).find((x) => x.id === id);
    if (!d) return [];
    if (store.conteudoPendente && store.conteudoPendente(d) && store.garantirConteudoDoc) {
      await store.garantirConteudoDoc(id);
      d = (store.get().documentos || []).find((x) => x.id === id) || d;
    }
    const rot = rotuloDocumento(st, d);
    if (Array.isArray(d.paginas) && d.paginas.length) {
      // Página a página (a referência «p. N» viaja com o trecho); páginas longas são partidas.
      return (semQuestoes ? teoriaDoDoc(d).paginas : d.paginas).flatMap((p) => fatiar(semQuestoes ? semSumario(p.texto) : p.texto || "", `${rot}, p. ${p.n}`, { numerar: false }));
    }
    return fatiar(semQuestoes ? semSumario(teoriaDoDoc(d).texto) : d.texto || "", rot);
  }
  if (tipo === "res") {
    const r = (st.resumos || []).find((x) => x.id === id);
    if (!r) return [];
    const ext = semQuestoes ? (h) => separarQuestoes(linhasDeHTML(h)).texto : stripHTML;
    // Etapa 5 (§13.4): fora dos prompts, o único leitor deste ramo com resumo é «Organizar sem IA»
    // (compila sem IA): o complemento segue marcado como texto, para não virar material.
    return fatiar(paraIA ? comFormulasTex(r.conteudoHTML, ext) : ext(marcarComplementos(r.conteudoHTML)), r.titulo || "Resumo");
  }
  if (tipo === "aula") {
    const g = (st.gravacoes || []).find((x) => x.id === id);
    if (!g) return [];
    let dados = transcricaoEmMemoria(id);
    if (!dados) { try { dados = await carregarTranscricao(id, (g.transcricao && g.transcricao.hash) || null); } catch (_) { dados = null; } }
    if (!dados) return [];
    // Trechos de ~3 min com o minuto de início (a fala do professor, não o material).
    const falas = trechosParaBusca(dados, 180).map((x) => ({ rotulo: `${g.titulo || "Aula"} · ${fmtTempo(x.t)} (fala do professor)`, texto: x.texto }));
    return semQuestoes ? separarPaginas(falas) : falas;
  }
  if (tipo === "lei" || tipo === "jur") {
    const { lei, juris } = gruposDeIndicacoes(st);
    const g = (tipo === "lei" ? lei : juris).get(id);
    if (!g) return [];
    // Um trecho por dispositivo/tese, com a referência (o texto da lei vai literal).
    return g.itens.map((i) => ({ rotulo: `${i.referencia}${tipo === "jur" && i.tribunal && !String(i.referencia).includes(i.tribunal) ? ". " + i.tribunal : ""}`, texto: String(i.texto || "").trim() }));
  }
  if (tipo === "fc") {
    const top = id === "_" ? null : id;
    const nome = nomeTopicoDe(st, top);
    // Um trecho por cartão: frente e verso inteiros, como estão.
    return (st.flashcards || []).filter((c) => (c.topicoId || null) === top).map((c, i) => ({ rotulo: `Flashcard ${i + 1} · ${nome}`, texto: semQuestoes && c.fonte && c.fonte.tipo === "questao" ? MARCA : `${String(c.frente || "").trim()}\n→ ${String(c.verso || "").trim()}` }));
  }
  if (tipo === "err") {
    const top = id === "_" ? null : id;
    const nome = nomeTopicoDe(st, top);
    const erros = (store.cadernoErros ? store.cadernoErros() : []).filter((e) => (topicoDoErro(e) || null) === top);
    return erros.map((e, i) => {
      // O caderno guarda questões respondidas: só as que o próprio app gerou podem servir de fonte.
      if (semQuestoes && !(e.questao && e.questao.geracao)) return { rotulo: `Erro ${i + 1} · ${nome}`, texto: MARCA };
      const enun = e.manual ? e.descricao : e.questao ? e.questao.enunciado : "";
      const cert = e.manual ? e.correto : e.questao && Array.isArray(e.questao.alternativas) ? e.questao.alternativas[e.questao.gabarito] : "";
      return { rotulo: `Erro ${i + 1} · ${nome}`, texto: `${String(enun || "").trim()}${cert ? `\nResposta certa: ${String(cert).trim()}` : ""}` };
    }).filter((x) => x.texto.trim());
  }
  if (tipo === "arq") {
    const a = arquivos[id];
    if (!a) return [];
    if (!semQuestoes) return a.secoes ? fatiarSecoes(a.secoes) : fatiar(a.texto, a.nome);
    if (!a.secoes) return fatiar(semSumario(separarQuestoes(a.texto).texto), a.nome);
    const limpos = separarPaginas(a.secoes.flatMap((s) => s.itens || []));
    return fatiarSecoes(a.secoes.map((s) => ({ ...s, itens: limpos.splice(0, (s.itens || []).length) })));
  }
  return [];
}

// Planilha/CSV/apresentação (office.js): cada seção já sabe de onde veio; os trechos juntam LINHAS
// inteiras (nunca cortam uma linha da planilha ao meio) e dizem o intervalo: «aba «X» · linhas 2–40».
// `local: true` = o rótulo já é a localização (organizarSemIA não renumera).
export function fatiarSecoes(secoes) {
  const out = [];
  for (const s of secoes || []) {
    // PDF: um trecho por PÁGINA (a origem fica exata e diz qual página veio da IA); página longa
    // vira partes, cada uma ainda com o número da página.
    if (s.unidade === "paginas") {
      for (const it of s.itens || []) {
        const base = it.figura ? `${s.rotulo}, p. ${it.ref} · figuras (texto lido pela IA)` : `${s.rotulo}, p. ${it.ref}${it.ia ? " (lida pela IA)" : ""}`;
        fatiar(it.texto, base).forEach((t) => out.push({ ...t, local: true }));
      }
      continue;
    }
    const grupos = [];
    let atual = [], tam = 0;
    // Frente 64 (D-64d): .txt, .md e .docx chegam como UM item com o texto inteiro. Item maior que 1,5 trecho
    // é dividido como o material salvo (fatiar: parágrafos e frases), senão some de qualquer orçamento menor
    // que o arquivo (no chat, acima de 12 mil; na geração, acima de 48 mil).
    const itens = s.unidade === "texto"
      ? (s.itens || []).flatMap((it) => (String(it.texto || "").length > TAM_TRECHO * 1.5 ? fatiar(it.texto, s.rotulo, { numerar: false }).map((t) => ({ ...it, texto: t.texto })) : [it]))
      : s.itens || [];
    for (const it of itens) {
      if (atual.length && tam + it.texto.length > TAM_TRECHO) { grupos.push(atual); atual = []; tam = 0; }
      atual.push(it); tam += it.texto.length + 1;
    }
    if (atual.length) grupos.push(atual);
    grupos.forEach((g, i) => {
      let rotulo = s.rotulo;
      if (s.unidade === "linhas") {
        const refs = g.map((x) => x.ref).filter((x) => x != null);
        const a = Math.min(...refs), b = Math.max(...refs);
        rotulo += a === b ? ` · linha ${a}` : ` · linhas ${a} a ${b}`;
      } else if (grupos.length > 1) rotulo += ` (parte ${i + 1} de ${grupos.length})`;
      out.push({ rotulo, texto: g.map((x) => x.texto).join("\n"), local: true });
    });
  }
  return out;
}

// ---------------------------------------------------------------- relevância pelo foco
// Em relevancia.js (as partes do material usam a mesma regra); reexportado para quem já importava daqui.
export { termosDoFoco, pontuar } from "./relevancia.js";

// Escolhe os trechos dentro do orçamento. Com foco: os mais relevantes, mas cada fonte que tem
// algo relevante garante ao menos uma parte do orçamento. Sem foco: amostra proporcional
// espalhada pela fonte (começo, meio e fim), não só o começo.
// `questoes`: as guardadas; na amostra, o trecho ainda não usado vem antes.
export function selecionarTrechos(porFonte, foco, orcamento = ORCAMENTO, questoes = []) {
  const termos = termosDoFoco(foco);
  const fontes = porFonte.filter((f) => f.trechos.length);
  if (!fontes.length) return { escolhidos: [], semRelevancia: [] };
  const escolhidos = [];
  const semRelevancia = [];
  let usado = 0;
  const cabe = (t) => usado + t.texto.length <= orcamento;
  const pegar = (f, t) => { escolhidos.push({ ...t, fonte: f.fonte, ordem: f.trechos.indexOf(t), fi: fontes.indexOf(f) }); usado += t.texto.length; };
  if (termos.length) {
    const pont = fontes.map((f) => f.trechos.map((t) => ({ t, p: pontuar(t.texto, termos) })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p));
    fontes.forEach((f, i) => { if (!pont[i].length) semRelevancia.push(f.fonte.titulo); });
    // 1ª rodada: a cota de cada fonte relevante; 2ª: o resto por pontuação global.
    const relevantes = pont.filter((x) => x.length).length || 1;
    const cota = Math.floor(orcamento / relevantes / 2);
    pont.forEach((lista, i) => { let u = 0; for (const x of lista) { if (u + x.t.texto.length > cota || !cabe(x.t)) break; pegar(fontes[i], x.t); u += x.t.texto.length; x.usado = true; } });
    const resto = pont.flatMap((lista, i) => lista.filter((x) => !x.usado).map((x) => ({ ...x, i }))).sort((a, b) => b.p - a.p);
    for (const x of resto) if (cabe(x.t)) pegar(fontes[x.i], x.t);
  } else {
    const total = fontes.reduce((a, f) => a + f.trechos.reduce((b, t) => b + t.texto.length, 0), 0);
    fontes.forEach((f) => {
      const tam = f.trechos.reduce((b, t) => b + t.texto.length, 0);
      const cota = Math.max(TAM_TRECHO, Math.floor(orcamento * (tam / total)));
      if (tam <= cota) { f.trechos.forEach((t) => cabe(t) && pegar(f, t)); return; }
      const k = Math.max(1, Math.floor(cota / TAM_TRECHO));
      const passo = f.trechos.length / k;
      const usos = usosPorParte(f.trechos.map((t) => t.texto), questoes).map((u, i) => u + (pareceQuestao(f.trechos[i].texto) ? 1 : 0));
      for (let j = 0; j < k; j++) {
        const ini = Math.floor(j * passo), fim = Math.max(ini + 1, Math.floor((j + 1) * passo));
        let i = ini;
        for (let x = ini + 1; x < fim; x++) if (usos[x] < usos[i]) i = x;
        const t = f.trechos[i];
        if (t && cabe(t)) pegar(f, t);
      }
    });
  }
  // Ordem de leitura: fonte a fonte, na ordem original de cada uma.
  escolhidos.sort((a, b) => a.fi - b.fi || a.ordem - b.ordem);
  return { escolhidos, semRelevancia };
}

// Agrupa os trechos em partes que cabem num pedido (questões/flashcards), sem misturar
// pedaços de fontes diferentes além do necessário.
export function montarPartes(escolhidos, tam = TAM_PARTE) {
  const partes = [];
  let atual = "";
  for (const t of escolhidos) {
    const bloco = `[${t.rotulo}]\n${t.texto}`;
    if (atual && (atual + "\n\n" + bloco).length > tam) { partes.push(atual); atual = ""; }
    atual = atual ? atual + "\n\n" + bloco : bloco;
  }
  if (atual) partes.push(atual);
  return partes;
}

// Consolida várias fontes em 1 bloco <= limite (24.000 chars) para geração de questões (MC/C-E),
// sanitizando os rótulos [Fonte: ...] por D5 apenas no payload enviado à IA (sem alterar nomes
// salvos na interface) e informando quais fontes entraram e quais ficaram fora.
// Frente 63: o nome de um ARQUIVO anexado não vai à IA (regra D5 do chat com anexos; o #186
// passou a mandar «[Fonte: nome.csv]»). Vai «Arquivo N»; a tela continua mostrando o nome real.
function rotuloParaIA(grupo, g, nomesBanca) {
  return grupo.arquivo ? `Arquivo ${g + 1}` : sanitizarRotuloD5(grupo.titulo, nomesBanca, `Fonte ${g + 1}`);
}
export function consolidarMultiParaQuestoes(escopo, {
  limite = LIMITE_ESCOPO_INTEIRO_QUESTOES,
  nomesBanca = [],
} = {}) {
  const escolhidos = Array.isArray(escopo && escopo._escolhidos) ? escopo._escolhidos : [];
  const nomesOriginais = Array.isArray(escopo && escopo.fonte && escopo.fonte.fontes) ? escopo.fonte.fontes : [];
  if (!escolhidos.length) {
    const fallbackTxt = String((escopo && escopo.texto) || "").slice(0, limite);
    return {
      texto: fallbackTxt,
      fontesTotal: nomesOriginais.length || 1,
      fontesUsadas: nomesOriginais.length || 1,
      fontesFora: [],
    };
  }
  // Agrupa trechos por fonte (preservando ordem interna) para distribuir em round-robin se exceder limite
  const porF = new Map();
  for (const t of escolhidos) {
    const k = (t.fonte && (t.fonte.id || t.fonte.titulo)) || t.rotulo || "fonte";
    if (!porF.has(k)) porF.set(k, { titulo: (t.fonte && t.fonte.titulo) || t.rotulo || "Fonte", arquivo: !!(t.fonte && t.fonte.tipo === "arquivo"), trechos: [] });
    porF.get(k).trechos.push(t);
  }
  const grupos = [...porF.values()];
  const selecionados = [];
  const idxPorGrupo = grupos.map(() => 0);
  let usado = 0;
  let progrediu = true;
  while (progrediu) {
    progrediu = false;
    for (let g = 0; g < grupos.length; g++) {
      const i = idxPorGrupo[g];
      if (i >= grupos[g].trechos.length) continue;
      const t = grupos[g].trechos[i];
      const rotLimpo = rotuloParaIA(grupos[g], g, nomesBanca);
      const bloco = `[Fonte: ${rotLimpo}]\n${String(t.texto || "").trim()}`;
      const extra = selecionados.length ? MARCADOR_OMISSAO_TRECHO.length + 4 : 0;
      if (usado + extra + bloco.length <= limite) {
        selecionados.push({ g, ordem: i, tituloOrig: grupos[g].titulo, bloco });
        usado += extra + bloco.length;
        idxPorGrupo[g]++;
        progrediu = true;
      } else {
        idxPorGrupo[g] = grupos[g].trechos.length; // esta fonte não cabe mais neste bloco
      }
    }
  }
  if (!selecionados.length) {
    const g0 = grupos[0];
    const rotLimpo = rotuloParaIA(g0, 0, nomesBanca);
    const cab = `[Fonte: ${rotLimpo}]\n`;
    selecionados.push({ g: 0, ordem: 0, tituloOrig: g0.titulo, bloco: cab + String(g0.trechos[0].texto || "").slice(0, Math.max(500, limite - cab.length)).trim() });
  }
  // Reordena por fonte e ordem interna original
  selecionados.sort((a, b) => (a.g - b.g) || (a.ordem - b.ordem));
  const usadosTitulos = new Set(selecionados.map((s) => s.tituloOrig));
  const todasFontes = nomesOriginais.length ? nomesOriginais : grupos.map((g) => g.titulo);
  const fontesFora = todasFontes.filter((n) => !usadosTitulos.has(n));
  const pedacos = [];
  for (let i = 0; i < selecionados.length; i++) {
    if (i > 0 && selecionados[i].g === selecionados[i - 1].g && selecionados[i].ordem > selecionados[i - 1].ordem + 1) {
      pedacos.push(MARCADOR_OMISSAO_TRECHO);
    }
    pedacos.push(selecionados[i].bloco);
  }
  return {
    texto: pedacos.join("\n\n"),
    fontesTotal: todasFontes.length,
    fontesUsadas: todasFontes.length - fontesFora.length,
    fontesFora,
  };
}

// ORGANIZAR SEM IA (v0.24). Junta TODOS os trechos de TODAS as fontes marcadas, na ordem das
// fontes e, dentro de cada uma, na ordem original, cada trecho com a sua localização. Não há
// amostragem nem seleção por relevância (o foco só vale para a síntese com IA). Não reescreve: o
// texto é copiado como está. O que muda, e vai escrito no topo de cada página gerada:
//  - espaços e quebras de linha são normalizados; a formatação de páginas do Caderno (negrito,
//    tabelas) não é mantida, porque elas entram como texto;
//  - localização: «p. N» SÓ quando o material guarda a paginação do PDF; nos demais casos,
//    «trecho N de M» da fonte (nunca um número de página inventado);
//  - limite técnico: uma página do Caderno leva até MAX_CARACTERES_PAGINA de texto. Passando
//    disso, o conteúdo segue em «Parte 2 de N», «Parte 3 de N»…, sem cortar trecho no meio.
// Devolve { paginas: [html], relatorio } ou lança erro legível.
export const MAX_CARACTERES_PAGINA = 200000;
const escH = (x) => String(x || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export async function organizarSemIA(store, ids, { arquivos = {}, maxPagina = MAX_CARACTERES_PAGINA } = {}) {
  const catalogo = listarFontes(store);
  const extras = Object.entries(arquivos).map(([id, a]) => ({ id: "arq:" + id, tipo: "arquivo", titulo: a.nome, topicoId: null }));
  if (!(ids || []).length) throw new Error("Marque ao menos uma fonte.");
  const fontes = ids.map((id) => catalogo.find((f) => f.id === id) || extras.find((f) => f.id === id)).filter(Boolean);
  // Marcada mas fora do catálogo (material sem texto, item apagado): NÃO some em silêncio.
  const st0 = store.get();
  const nomeDe = (id) => { const [t, x] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)]; const d = t === "doc" && (st0.documentos || []).find((y) => y.id === x); const r = t === "res" && (st0.resumos || []).find((y) => y.id === x); return (d && d.titulo) || (r && r.titulo) || id; };
  const faltantes = ids.filter((id) => !fontes.some((f) => f.id === id)).map(nomeDe);
  const rel = { fontesMarcadas: ids.length, fontesComTexto: 0, vazias: [...faltantes], trechos: 0, caracteres: 0, partes: 1 };
  // Blocos na ordem: cabeçalho de fonte e trechos. Cada bloco sabe seu tamanho (para dividir).
  const blocos = [];
  for (const f of fontes) {
    const trechos = await trechosDaFonte(store, f, arquivos);
    if (!trechos.length) { rel.vazias.push(f.titulo); continue; }
    rel.fontesComTexto++;
    blocos.push({ cab: true, html: `<h3>${escH(f.titulo)}</h3>`, tam: 0, fonte: f.titulo });
    const paginado = trechos.some((t) => / p\. \d+$/.test(t.rotulo));
    trechos.forEach((t, i) => {
      const local = paginado || t.local || trechos.length === 1 ? t.rotulo : `${t.rotulo.replace(/ \(parte \d+\)$/, "")} · trecho ${i + 1} de ${trechos.length}`;
      const corpo = escH(t.texto).split(/\n{2,}/).map((p) => p.replace(/\n/g, "<br>")).join("</p><p>");
      blocos.push({ html: `<p><i>${escH(local)}</i></p><blockquote><p>${corpo}</p></blockquote>`, tam: t.texto.length, fonte: f.titulo });
      rel.trechos++;
      rel.caracteres += t.texto.length;
    });
  }
  if (!rel.trechos) throw new Error("As fontes marcadas não têm texto para organizar.");
  // Divide em partes sem quebrar trecho; o cabeçalho da fonte se repete na parte seguinte.
  const partes = [[]];
  let usado = 0, fonteAtual = "";
  for (const b of blocos) {
    if (b.cab) { fonteAtual = b.fonte; partes[partes.length - 1].push(b); continue; }
    if (usado && usado + b.tam > maxPagina) {
      partes.push([{ cab: true, html: `<h3>${escH(fonteAtual)} (continuação)</h3>`, tam: 0 }]);
      usado = 0;
    }
    partes[partes.length - 1].push(b);
    usado += b.tam;
  }
  rel.partes = partes.length;
  const comuns = [
    "Montado sem IA: os trechos foram copiados como estão nas fontes, na ordem, cada um com a sua localização. Nada foi resumido ou reescrito.",
    "Espaços e quebras de linha foram normalizados; a formatação de páginas do Caderno (negrito, tabelas) não foi mantida.",
    "“p. N” aparece só quando o material guarda a paginação do PDF; nos outros casos a localização é o trecho dentro da fonte.",
  ];
  const relatorios = [];
  const paginas = partes.map((blks, k) => {
    const nT = blks.filter((b) => !b.cab).length;
    const itens = [...comuns];
    itens.push(`Cobertura: ${rel.fontesComTexto} de ${rel.fontesMarcadas} fontes marcadas e todos os ${rel.trechos} trechos delas${partes.length > 1 ? `, divididos em ${partes.length} partes (limite de ${maxPagina.toLocaleString("pt-BR")} caracteres por página). Esta é a parte ${k + 1} de ${partes.length}, com ${nT} trechos` : ""}.`);
    if (rel.vazias.length) itens.push(`Sem texto disponível (ficaram de fora): ${rel.vazias.map(escH).join("; ")}. Abra a fonte para conferir; material no cofre precisa estar baixado.`);
    for (const l of avisosDosArquivos(ids, arquivos)) itens.push(escH(l));
    // v0.24j: o relatório é dado da página (expansível discreto no Caderno), não texto dela.
    relatorios.push({ titulo: "Como esta página foi montada", linhas: itens, faltam: [] });
    return blks.map((b) => b.html).join("");
  });
  return { paginas, relatorios, relatorio: rel };
}

// O que não foi lido nos arquivos marcados (gráficos, imagens, fórmulas…), para o relatório da página.
export function avisosDosArquivos(ids, arquivos = {}) {
  const out = [];
  for (const id of ids || []) {
    if (!String(id).startsWith("arq:")) continue;
    const a = arquivos[id.slice(4)];
    if (a && (a.avisos || []).length) out.push(`${a.nome}: ${a.avisos.join(" ")}`);
  }
  return out;
}

// ESCOPO para os geradores (mesmo formato de store.resolverEscopo, modo "multi").
// `integral: true` (o RESUMO): todos os trechos de todas as fontes marcadas, na ordem; o foco NÃO
// filtra, só orienta a ênfase da IA (decisão do usuário: o resumo leva o material inteiro).
// Sem `integral` (questões, flashcards, mapa): o foco seleciona os trechos que falam dele.
export async function montarEscopoMulti(store, ids, { foco = "", arquivos = {}, orcamento = ORCAMENTO, integral = false, semQuestoes = !integral, temaSeSemTeoria = false } = {}) {
  const catalogo = listarFontes(store);
  const extras = Object.entries(arquivos).map(([id, a]) => ({ id: "arq:" + id, tipo: "arquivo", titulo: a.nome, topicoId: null }));
  const fontes = ids.map((id) => catalogo.find((f) => f.id === id) || extras.find((f) => f.id === id)).filter(Boolean);
  const porFonte = [];
  let corte = false; // houve questões de prova retiradas
  for (const f of fontes) {
    let trechos = await trechosDaFonte(store, f, arquivos, { semQuestoes, paraIA: true }); // montarEscopoMulti só serve a prompts
    if (semQuestoes && store.questoesDeProva) trechos = tirarConhecidas(trechos, store.questoesDeProva());
    if (semQuestoes && trechos.some((t) => t.texto.includes(MARCA))) {
      trechos = trechos.map((t) => ({ ...t, texto: semMarcas(t.texto) })).filter((t) => /\p{L}{3}/u.test(t.texto));
      corte = true;
    }
    porFonte.push({ fonte: f, trechos });
  }
  if (corte && !temTeoria(porFonte.flatMap((x) => x.trechos.map((t) => t.texto)).join("\n"))) {
    // Onda 4 (princípio 5): só sobraram questões de prova. Para questões e flashcards, quem pede (temaSeSemTeoria) recebe o
    // TEMA, e o store gera por ele, sem levar à IA nada da prova. Mapa e resumo continuam avisando.
    if (temaSeSemTeoria) {
      const st = store.get ? store.get() : {};
      const nomes = [...new Set(fontes.map((f) => ((st.topicos || []).find((t) => t.id === f.topicoId) || {}).nome).filter(Boolean))];
      const tema = String(foco || "").trim() || nomes.join("; ");
      if (tema) return { modo: "multi", texto: "", semTeoria: true, tema, fonteIds: ids, avisos: {}, fonte: { titulo: `Tema: ${tema}`, fontes: fontes.map((f) => f.titulo) } };
    }
    throw erroSemTeoria();
  }
  const vazias = porFonte.filter((x) => !x.trechos.length).map((x) => x.fonte.titulo);
  let escolhidos, semRelevancia;
  if (integral) {
    const termos = termosDoFoco(foco);
    semRelevancia = termos.length ? porFonte.filter((x) => x.trechos.length && !x.trechos.some((t) => pontuar(t.texto, termos) > 0)).map((x) => x.fonte.titulo) : [];
    escolhidos = porFonte.flatMap((x, fi) => x.trechos.map((t, ordem) => ({ ...t, fonte: x.fonte, ordem, fi })));
  } else ({ escolhidos, semRelevancia } = selecionarTrechos(porFonte, foco, orcamento, store.get().questoes));
  const disponivel = porFonte.reduce((a, f) => a + f.trechos.reduce((b, t) => b + t.texto.length, 0), 0);
  const texto = escolhidos.map((t) => `[${t.rotulo}]\n${t.texto}`).join("\n\n");
  const tops = [...new Set(fontes.map((f) => f.topicoId).filter(Boolean))];
  const nomes = fontes.map((f) => f.titulo);
  const rotFontes = nomes.length <= 2 ? nomes.join(" + ") : `${nomes.length} fontes`;
  const focoLimpo = String(foco || "").trim();
  return {
    modo: "multi",
    corte,
    texto,
    partes: montarPartes(escolhidos),
    _escolhidos: escolhidos,
    foco: focoLimpo || null,
    integral: !!integral,
    contexto: focoLimpo ? `${focoLimpo} (a partir de: ${nomes.join("; ").slice(0, 300)})` : `Conteúdo combinado de: ${nomes.join("; ").slice(0, 300)}`,
    fonte: { tipo: "multi", titulo: focoLimpo ? `${focoLimpo} · ${rotFontes}` : rotFontes, fontes: nomes },
    topicoId: tops.length === 1 ? tops[0] : null,
    docIds: fontes.filter((f) => f.id.startsWith("doc:")).map((f) => f.id.slice(4)),
    // As fontes do catálogo usadas (sem os arquivos soltos): «Acrescentar fontes» parte delas.
    fonteIds: fontes.filter((f) => !f.id.startsWith("arq:")).map((f) => f.id),
    bloco: null,
    avisos: { vazias, semRelevancia, trechos: escolhidos.length, caracteres: texto.length, disponivel },
    avisosArquivos: avisosDosArquivos(ids, arquivos).map((x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;")),
  };
}

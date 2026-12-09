// CONFERÊNCIA DA ANÁLISE DO MENTOR (09/12/2026). Corta da resposta da IA o que os dados enviados
// não sustentam, sem chamada extra, e registra cada corte para o aluno ver:
//   1. CONSEQUÊNCIA INVENTADA: «para não perder a prova», «sob pena de eliminação» etc. O app não
//      sabe o que acontece se um lembrete não for cumprido; o lembrete é repetido como está.
//      Sem data de prova no panorama, também sai a frase que fala em data ou dias até a prova.
//   2. RELEVÂNCIA SEM DADO: «tópico de alta relevância», «muito cobrado», «cai muito». O panorama
//      só traz relevância em topicosPrioritarios (peso ≥ 61) e incidência na Lei Seca; o adjetivo
//      fica só na frase que cita um desses nomes.
// Funções puras. Quem chama: store.analisarComMentor e store.trocarItemDoMentor.

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Perda/eliminação ligada a prova, vaga, inscrição, prazo… (não «perder o ritmo»).
const PERDA = /\b(perder|perde|perda|perdera)\b[^.;!?]*\b(prova|vaga|inscricao|concurso|prazo|certame|nomeacao|posse|data)\b|\b(eliminad|eliminac|desclassific|indeferid)\w*/;
const MARCA_CONSEQ = /\b(para nao|pra nao|sob pena|senao|caso contrario|sem isso|do contrario|risco de|ou (voce )?(perde|vai perder|pode perder)|podendo|o que pode)\b/;
// Fala em data da prova ou dias até ela.
const DATA_PROVA = /\b(faltam?|restam?) \d+ dias?\b|\b\d+ dias? (para|ate) a prova\b|\ba prova (e|sera|acontece) (em|no dia|dia)\b|\bdata da prova (e|sera)\b|\bna reta final\b/;

const ADJ = "(?:alt[ao]|altissim[ao]|grande|maior|elevad[ao]|muita|forte) (?:relevancia|incidencia|peso|cobranca|importancia)(?: (?:no|para o|na|para a) (?:edital|concurso|prova|banca))?";
const MUITO = "(?:altamente|muito|bastante|extremamente|frequentemente|sempre) (?:relevantes?|cobrad[oa]s?|important[e]s?|frequentes?)(?: (?:em|nas|na|pela) (?:provas?|banca|concursos?))?";
const REL = [
  // aposto: «Controle, tópico de alta relevância, caiu» → «Controle caiu»
  new RegExp(String.raw`\s*,\s*(?:um |uma |o |a )?(?:topico|tema|assunto|materia|ponto)s? (?:de|com) ${ADJ}\s*(?=,)`, "g"),
  // predicado: «Recursos é muito cobrado em provas e está fraco» → «Recursos está fraco»
  new RegExp(String.raw`\s+(?:e|sao|esta|estao|eh) (?:um |uma )?(?:${MUITO}|(?:topico|tema|assunto)s? (?:de|com) ${ADJ})(?: e\b)?`, "g"),
  // adjunto: «Tópico de alta relevância com 83 questões» → «Tópico com 83 questões»
  new RegExp(String.raw`\s+(?:de|com) ${ADJ}(?: e(?= (?:com|de|tem|esta|segue)\b))?`, "g"),
  new RegExp(String.raw`\s*,?\s*${MUITO}`, "g"),
  /\s*,?\s*(?:que|o que) (?:mais )?cai (?:muito|bastante|sempre|com frequencia)(?: (?:em|na|nas) provas?)?/g,
  /\s*,?\s*(?:que|o que) mais cai(?: (?:em|na|nas) provas?)?/g,
];

// Corta trechos de `orig` usando regex aplicadas à versão sem acento (mesmo comprimento).
function cortarPorRegex(orig, regs) {
  let t = orig;
  for (const re of regs) {
    const n = norm(t);
    const faixas = [];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(n))) { faixas.push([m.index, m.index + m[0].length]); if (!re.global) break; }
    for (const [a, b] of faixas.reverse()) {
      const corte = t.slice(a, b);
      let fimB = b;
      if (/^\s*,/.test(corte) && /^\s*,/.test(t.slice(b))) fimB = b + t.slice(b).indexOf(",") + 1;
      t = t.slice(0, a) + (fimB > b ? " " : "") + t.slice(fimB);
    }
  }
  return t;
}
const limpar = (t) => t.replace(/\s{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*([.;!?])/g, "$1").replace(/^[\s,;:—–-]+/, "").replace(/[\s,;:—–-]+$/, "").trim();
const comPonto = (t, orig) => (/[.!?]$/.test(orig.trim()) && t && !/[.!?]$/.test(t) ? `${t}.` : t);

// Frases (com o separador) — mantém o texto original intacto ao recompor.
// Fim de frase = . ! ? seguido de espaço e maiúscula (ou do fim): «art. 5º» não parte a frase.
const frases = (txt) => (String(txt).match(/[\s\S]*?(?:[.!?]+(?=\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ«"])|$)\s*/g) || []).filter(Boolean);

// Uma frase: corta a oração da consequência (e a da data da prova, se não há prova).
function conferirFrase(f, ctx, cortes, onde) {
  let atual = f;
  const fn = norm(f);
  if (PERDA.test(fn) || (!ctx.temProva && DATA_PROVA.test(fn))) {
    const partes = f.split(/(;|\s[—–]\s)/);
    let out = "";
    for (let i = 0; i < partes.length; i++) {
      const p = partes[i];
      if (/^(;|\s[—–]\s)$/.test(p)) continue;
      const pn = norm(p);
      const ruim = PERDA.test(pn) || (!ctx.temProva && DATA_PROVA.test(pn));
      if (!ruim) { out += (out ? "; " : "") + p.trim(); continue; }
      if (i === 0) {
        // Primeira oração: corta a partir da marca («para não…»); sem marca, a frase sai inteira.
        const m = MARCA_CONSEQ.exec(pn);
        const resto = m ? limpar(p.slice(0, m.index)) : "";
        if (resto && resto.split(" ").length >= 2) out += resto;
      }
      // Orações seguintes («; garanta X para não perder a prova») saem inteiras.
    }
    const novo = comPonto(limpar(out), f);
    if (novo !== f.trim()) {
      cortes.push({ onde, antes: f.trim(), depois: novo, motivo: PERDA.test(fn) ? "consequência que os seus dados não trazem" : "data da prova que não está cadastrada" });
      atual = novo ? `${novo}${/\s$/.test(f) ? " " : ""}` : "";
    }
  }
  const an = norm(atual);
  if (REL.some((re) => { re.lastIndex = 0; return re.test(an); }) && !ctx.relevantes.some((nome) => nome && an.includes(nome))) {
    let novo = comPonto(limpar(cortarPorRegex(atual, REL)), atual);
    if (novo.replace(/[.!?:]/g, "").split(/\s+/).filter(Boolean).length < 3) novo = "";
    if (novo !== atual.trim()) {
      cortes.push({ onde, antes: atual.trim(), depois: novo, motivo: "relevância que não está nos seus dados" });
      atual = `${novo}${/\s$/.test(atual) ? " " : ""}`;
    }
  }
  return atual;
}

export function conferirTexto(txt, ctx, cortes, onde) {
  if (!txt) return txt;
  return frases(txt).map((f) => conferirFrase(f, ctx, cortes, onde)).join("").trim();
}

// ctx a partir do panorama enviado à IA.
export function contextoConferencia(panorama) {
  const p = panorama || {};
  const relevantes = [
    ...(p.topicosPrioritarios || []),
    ...(((p.leiSeca || {}).pqNaoTreinadaEx) || []),
  ].map(norm).filter(Boolean);
  return { temProva: !!(p.prova && p.prova.data), relevantes };
}

// Confere o plano inteiro. Devolve o plano com os textos corrigidos e `conferencia.cortes`.
export function conferirPlano(plano, panorama) {
  if (!plano) return plano;
  const ctx = contextoConferencia(panorama);
  const cortes = [];
  const c = (t, onde) => conferirTexto(t, ctx, cortes, onde);
  const lista = (l, onde) => (l || []).map((x) => c(String(x), onde)).filter((x) => x && x.trim());
  const acoes = plano.acoes ? { ...plano.acoes } : plano.acoes;
  if (acoes && acoes.missoes) acoes.missoes = acoes.missoes.map((m) => ({ ...m, porque: c(m.porque, "tarefa") }));
  if (acoes && acoes.metas && acoes.metas.justificativa) acoes.metas = { ...acoes.metas, justificativa: c(acoes.metas.justificativa, "metas") };
  const novo = {
    ...plano,
    analise: c(plano.analise, "análise"),
    atencao: lista(plano.atencao, "atenção"),
    melhorar: lista(plano.melhorar, "melhorar"),
    prioridades: (plano.prioridades || []).map((p) => ({ titulo: c(p.titulo, "prioridade"), motivo: c(p.motivo, "prioridade") })),
    acoes,
  };
  if (cortes.length) novo.conferencia = { cortes };
  else delete novo.conferencia;
  return novo;
}

// Um item trocado por «Pedir outra»: só o porquê das tarefas tem afirmação.
export function conferirItem(tipo, item, panorama) {
  if (tipo !== "missoes" || !item) return { item, cortes: [] };
  const cortes = [];
  return { item: { ...item, porque: conferirTexto(item.porque, contextoConferencia(panorama), cortes, "tarefa") }, cortes };
}

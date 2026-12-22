// Frente 73, E9 (M1): a relevância que o Mentor PROPÕE. Módulo puro (sem store, sem tela, sem IA):
// recebe as evidências já apuradas e devolve as propostas. Nada aqui aplica nada; o store guarda as
// propostas em `relPropostas` e só o clique do usuário as aplica (R2-8).
//
// Regras (PLANO §5):
// - Fontes, da mais forte para a mais fraca: provas anteriores > estatística do cursinho (material) >
//   lista colada > internet. Para cada tópico vale a fonte mais forte que tem evidência dele.
// - Uma régua só para todas (R2-6): o ACUMULADO dentro da disciplina, a mesma do material
//   (os primeiros 50% = Altíssima, até 75% = Alta, até 90% = Média, o resto = Baixa), aplicada à
//   contagem (provas), ao percentual (lista) ou à nota (internet). Um valor único conta pelo acumulado até
//   ele (a regra do material); valores iguais formam um grupo e recebem o mesmo nível, pelo meio do grupo, e o grupo do
//   maior valor é sempre Altíssima (senão uma disciplina com um tópico só daria «Baixa»).
// - Tópico sem ocorrência fica «sem evidência» por aquela fonte: nunca «Baixa» nem «Não cai».
// - Confiança das provas pelo número de provas em que o tópico apareceu: 1 = baixa, 2 = média, 3+ = alta.
// - Peso da disciplina na prova (M12), quando conhecido: disciplina com menos de 5% das questões não
//   passa de Média; com menos de 10%, não passa de Alta. O motivo diz isso.
// - A escolha do usuário vence (todo peso que já existe conta como «manual», R2-8): tópico manual não
//   recebe proposta, salvo a DIVERGÊNCIA (R2-12): evidência forte (provas, 3 ou mais) a dois níveis ou
//   mais de distância, mostrada uma vez.

export const NIVEIS = ["baixa", "media", "alta", "altissima"];
export const NIVEL_NOME = { nd: "Não cai", sem: "Sem classificação", baixa: "Baixa", media: "Média", alta: "Alta", altissima: "Altíssima" };
export const NIVEL_PESO = { baixa: 15, media: 40, alta: 70, altissima: 95 };
export const FONTES = ["provas", "material", "lista", "web"];
export const FONTE_NOME = { provas: "provas anteriores", material: "estatística do cursinho", lista: "lista colada", web: "pesquisa na internet", manual: "sua escolha", mentor: "Mentor" };
const FORCA = { provas: 4, material: 3, lista: 2, web: 1 };
const CONF_ORDEM = { baixa: 0, media: 1, alta: 2 };

// O nível de um tópico com a mesma fronteira do Edital (edital.js, relNamedValor; reta.js).
export function nivelAtual(t) {
  if (!t) return "sem";
  const p = t.peso || 0;
  if (p <= 0) return t.maisCai ? "alta" : t.naoCai === true ? "nd" : "sem";
  if (p <= 20) return "baixa";
  if (p < 50) return "media";
  if (p <= 80) return "alta";
  return "altissima";
}
// Quem decidiu a relevância atual. Sem `relOrigem`, todo peso que já existe é do usuário.
export function origemAtual(t) {
  if (!t) return null;
  const nivel = nivelAtual(t);
  if (nivel === "sem") return null;
  return t.relOrigem || "manual";
}
const posicao = (n) => (n === "nd" ? -1 : NIVEIS.indexOf(n));

// Acumulado dentro da disciplina. valores: Map(topicoId → número > 0). Devolve Map(topicoId → nível).
export function niveisPorAcumulado(valores) {
  const itens = [...valores].filter(([, v]) => Number(v) > 0).sort((a, b) => b[1] - a[1]);
  const total = itens.reduce((s, [, v]) => s + Number(v), 0);
  const out = new Map();
  if (!total) return out;
  let acum = 0;
  let i = 0;
  let primeiro = true;
  while (i < itens.length) {
    const v = itens[i][1];
    let j = i;
    while (j < itens.length && itens[j][1] === v) j++;
    // Empate: o meio do grupo (posição média), para que um grupo grande de valores iguais, típico de
    // contagens pequenas, não caia inteiro no fim da régua.
    const ini = acum;
    acum += v * (j - i);
    const pct = ((j - i > 1 ? (ini + acum) / 2 : acum) / total) * 100;
    const nivel = primeiro || pct <= 50 ? "altissima" : pct <= 75 ? "alta" : pct <= 90 ? "media" : "baixa";
    for (let k = i; k < j; k++) out.set(itens[k][0], nivel);
    primeiro = false;
    i = j;
  }
  return out;
}

export function confiancaProvas(nProvas) {
  return nProvas >= 3 ? "alta" : nProvas === 2 ? "media" : "baixa";
}

// Teto pelo peso da disciplina na prova (M12). pesos: Map(discId → nº de questões).
export function tetoDaDisciplina(discId, pesos) {
  if (!pesos || !pesos.size) return null;
  const total = [...pesos.values()].reduce((s, v) => s + (Number(v) || 0), 0);
  const p = Number(pesos.get(discId)) || 0;
  if (!total || !p) return null;
  const parte = (p / total) * 100;
  if (parte < 5) return { nivel: "media", parte };
  if (parte < 10) return { nivel: "alta", parte };
  return null;
}

const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;

// Evidências por fonte, já apuradas pelo store:
//   provas:   Map(topicoId → { n, provas })      (n questões, em `provas` provas distintas)
//   material: Map(topicoId → { nivel, titulo, pct })
//   lista:    Map(topicoId → { pct|null })        (sem %: entra como Alta, N12)
//   web:      Map(topicoId → { nota, confianca })
// topicos: [{id, nome, disciplinaId, peso, maisCai, naoCai, relOrigem}]
// Devolve [{ topicoId, nivel, fonte, confianca, motivo, divergencia? }] (sem os que não mudariam nada).
export function proporRelevancia({ topicos = [], provas = new Map(), material = new Map(), lista = new Map(), web = new Map(), pesosDisciplina = new Map() } = {}) {
  const porDisc = new Map();
  for (const t of topicos) {
    if (!porDisc.has(t.disciplinaId)) porDisc.set(t.disciplinaId, []);
    porDisc.get(t.disciplinaId).push(t);
  }
  const out = [];
  for (const [discId, tops] of porDisc) {
    const ids = new Set(tops.map((t) => t.id));
    const dentro = (m, f) => new Map([...m].filter(([id]) => ids.has(id)).map(([id, x]) => [id, f(x)]));
    const nivProvas = niveisPorAcumulado(dentro(provas, (x) => x.n || 0));
    const nivLista = niveisPorAcumulado(dentro(lista, (x) => (x.pct > 0 ? x.pct : 0)));
    const nivWeb = niveisPorAcumulado(dentro(web, (x) => x.nota || 0));
    const teto = tetoDaDisciplina(discId, pesosDisciplina);
    for (const t of tops) {
      const cands = [];
      const pv = provas.get(t.id);
      if (pv && nivProvas.has(t.id)) cands.push({ fonte: "provas", nivel: nivProvas.get(t.id), confianca: confiancaProvas(pv.provas || 1), motivo: `${plural(pv.n, "questão", "questões")} em ${plural(pv.provas || 1, "prova", "provas")}` });
      const mt = material.get(t.id);
      if (mt && mt.nivel) cands.push({ fonte: "material", nivel: mt.nivel, confianca: "media", motivo: `${mt.pct ? String(mt.pct).replace(".", ",") + "% da disciplina" : "tema destacado"} em “${mt.titulo || "material"}”` });
      const ls = lista.get(t.id);
      if (ls) cands.push({ fonte: "lista", nivel: ls.pct > 0 ? nivLista.get(t.id) || "alta" : "alta", confianca: "media", motivo: ls.pct > 0 ? `${String(ls.pct).replace(".", ",")}% na lista colada` : "na lista colada, sem percentual (entra como Alta)" });
      const wb = web.get(t.id);
      if (wb && nivWeb.has(t.id)) cands.push({ fonte: "web", nivel: nivWeb.get(t.id), confianca: wb.confianca === "alta" ? "media" : wb.confianca || "baixa", motivo: "pesquisa na internet sobre a banca" });
      if (!cands.length) continue;
      cands.sort((a, b) => FORCA[b.fonte] - FORCA[a.fonte]);
      const melhor = { ...cands[0] };
      if (teto && posicao(melhor.nivel) > posicao(teto.nivel)) {
        melhor.nivel = teto.nivel;
        melhor.motivo += `; a disciplina vale ${Math.round(teto.parte)}% da prova`;
      }
      const atual = nivelAtual(t);
      const origem = origemAtual(t);
      if (atual === melhor.nivel) continue;
      if (origem === "manual") {
        // R2-12: só a evidência forte das provas, e só quando a distância é grande.
        if (melhor.fonte !== "provas" || melhor.confianca !== "alta") continue;
        if (Math.abs(posicao(melhor.nivel) - posicao(atual)) < 2) continue;
        out.push({ topicoId: t.id, nivel: melhor.nivel, fonte: "provas", confianca: "alta", divergencia: true, atual,
          motivo: `Você marcou ${NIVEL_NOME[atual]}; ${melhor.motivo} indicam ${NIVEL_NOME[melhor.nivel]}` });
        continue;
      }
      out.push({ topicoId: t.id, nivel: melhor.nivel, fonte: melhor.fonte, confianca: melhor.confianca, motivo: melhor.motivo, atual });
    }
  }
  return out;
}

// Identidade de uma proposta: o mesmo tópico, nível e fonte é a MESMA proposta (descartar uma vez
// basta; ela não volta enquanto a evidência não mudar o nível).
export const chaveProposta = (p) => `${p.topicoId}|${p.nivel}|${p.fonte}`;

// Junta as propostas novas com as guardadas: as descartadas continuam guardadas (e barram a mesma
// proposta), as abertas que não valem mais saem, e as que continuam valendo mantêm o id.
export function reconciliarPropostas(guardadas = [], novas = [], { agora = new Date().toISOString(), novoId = () => Math.random().toString(36).slice(2) } = {}) {
  const descartadas = guardadas.filter((p) => p.descartada);
  const barradas = new Set(descartadas.map(chaveProposta));
  const abertas = new Map(guardadas.filter((p) => !p.descartada).map((p) => [chaveProposta(p), p]));
  const res = [...descartadas];
  for (const n of novas) {
    const k = chaveProposta(n);
    if (barradas.has(k)) continue;
    const velha = abertas.get(k);
    res.push(velha ? { ...velha, motivo: n.motivo, confianca: n.confianca, atual: n.atual } : { id: novoId(), ...n, em: agora });
  }
  return res;
}

// Efeito de aceitar (R2-5): quantos tópicos passam a Altíssima e Alta.
export function efeitoDasPropostas(props) {
  const conta = (n) => props.filter((p) => p.nivel === n && p.atual !== n).length;
  return { altissima: conta("altissima"), alta: conta("alta") };
}

// M3: «Prioridade do Mentor» (conta local, só ordena). Relevância × falta de domínio × tempo sem estudar.
// ap: { feitas, pct } | null; dias: dias desde o último estudo (null = nunca).
export function prioridadeMentor(t, ap, dias) {
  const nivel = nivelAtual(t);
  const rel = nivel === "nd" ? 0 : nivel === "sem" ? 0.3 : { baixa: 0.25, media: 0.5, alta: 0.8, altissima: 1 }[nivel];
  const dom = ap && ap.feitas >= 3 ? 1 - Math.min(100, ap.pct) / 100 : 0.6;
  const esq = dias == null ? 1 : Math.min(1, dias / 30);
  const nota = rel * (0.35 + 0.65 * dom) * (0.4 + 0.6 * esq);
  const partes = [`relevância ${NIVEL_NOME[nivel].toLowerCase()}`];
  partes.push(ap && ap.feitas >= 3 ? `${Math.round(ap.pct)}% de acerto` : "pouca prática");
  partes.push(dias == null ? "nunca estudado" : dias === 0 ? "estudado hoje" : `${plural(dias, "dia", "dias")} sem estudar`);
  return { nota, motivo: partes.join(", ") };
}

export const _CONF_ORDEM = CONF_ORDEM;

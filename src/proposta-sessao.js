// PROPOSTA DE SESSÃO (Onda 3, 29/11/2026): o registro de um toque.
//
// Puro: a partir do cronômetro e do que aconteceu no app desde que ele começou, monta a sessão
// pronta para o usuário só confirmar. O formulário de registro tinha ~22 controles; no caso
// comum, agora é 1 toque, e o formulário continua em "Ajustar", já preenchido.
//
// De onde vem cada campo (e só vem o que dá para saber; o resto fica vazio, não inventado):
//   tempo  → cronômetro (no Pomodoro, o acumulado de estudo);
//   tópico → o vínculo do cronômetro; senão o tópico da maioria das questões feitas na sessão;
//            senão o foco do dia. A tela diz de onde veio;
//   fase   → a do cronômetro; senão a do foco do dia;
//   questões → as tentativas registradas entre o início da sessão e agora;
//   leitura  → as páginas abertas nesse intervalo (src/atividade.js).

export function montarPropostaSessao({ snap, agora = Date.now(), tentativas = [], atividades = [], foco = null, existeTopico = () => true, perfilAtivoId = null }) {
  const tempoSeg = Math.round(snap.modo === "pomodoro" ? snap.pomoEstudoSeg || 0 : snap.elapsed || 0);
  // Início: o cronômetro guarda quando começou; versões antigas não guardavam, e aí estima-se
  // pelo tempo contado mais o tempo em pausa.
  const inicio = snap.iniciadoEm || agora - (tempoSeg + (snap.pausadoSeg || 0)) * 1000;
  const naSessao = (iso) => { const t = Date.parse(iso); return t >= inicio && t <= agora; };

  const tents = tentativas.filter((t) => t && naSessao(t.data));
  const qAcertos = tents.filter((t) => t.acertou).length;
  const qErros = tents.length - qAcertos;

  const outroConcurso = !!(snap.perfilId && perfilAtivoId && snap.perfilId !== perfilAtivoId);
  let topicoId = null, origemTopico = null;
  if (!outroConcurso && snap.topicoId && existeTopico(snap.topicoId)) {
    topicoId = snap.topicoId; origemTopico = "cronometro";
  } else {
    const cont = new Map();
    for (const t of tents) if (t.topicoId && existeTopico(t.topicoId)) cont.set(t.topicoId, (cont.get(t.topicoId) || 0) + 1);
    const maisFeito = [...cont].sort((a, b) => b[1] - a[1])[0];
    if (maisFeito) { topicoId = maisFeito[0]; origemTopico = "questoes"; }
    else if (foco && foco.topicoId && existeTopico(foco.topicoId)) { topicoId = foco.topicoId; origemTopico = "foco"; }
  }
  const fase = snap.fase || (foco && foco.fase) || "E";

  const porTitulo = new Map();
  for (const a of atividades) {
    if (!a || a.tipo !== "leitura" || a.em < inicio || a.em > agora) continue;
    const r = porTitulo.get(a.titulo) || { titulo: a.titulo, de: Infinity, ate: 0 };
    if (a.pagina) { r.de = Math.min(r.de, a.pagina); r.ate = Math.max(r.ate, a.pagina); }
    porTitulo.set(a.titulo, r);
  }
  const leituras = [...porTitulo.values()].map((r) => {
    const de = Number.isFinite(r.de) ? r.de : null;
    const ate = r.ate || null;
    return { titulo: r.titulo || null, de, ate, paginas: de && ate ? ate - de + 1 : 0 };
  });
  const paginas = leituras.reduce((s, l) => s + l.paginas, 0);

  return { tempoSeg, inicio, fase, topicoId, origemTopico, qAcertos, qErros, leituras, paginas, outroConcurso };
}

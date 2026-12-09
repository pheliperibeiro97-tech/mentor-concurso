// Dados sintéticos para as telas que o populador do Mentor deixa vazias, com o conteúdo que mais
// pressiona a largura: títulos longos, endereço sem espaço, várias etiquetas, alternativas extensas.
export async function popularCheio(page) {
  await page.evaluate(() => {
    const st = window.app.store, s = st.get();
    const tops = [...s.topicos], t = (i) => tops[i % tops.length].id;
    const longo = "Responsabilidade civil do Estado por omissão específica e genérica, teoria do risco administrativo e excludentes do nexo de causalidade";
    const url = "https://www.exemplo-sintetico.gov.br/legislacao/consulta/detalhada/ato-normativo-consolidado-com-anexos-2026-versao-final.html";
    const par = "Texto sintético de estudo, sem relação com obra real, usado só para ocupar a linha e conferir a quebra do parágrafo na largura da tela. ";
    // Tópico só com o conteúdo extenso: abre direto nele o cartão e a questão do modo foco.
    const ext = st.addTopico(tops[0].disciplinaId, "Tópico extenso sintético").id;
    for (let i = 0; i < 8; i++) {
      const paginas = [1, 2, 3].map((n) => ({ n, texto: `${par.repeat(6)}\n\n${i === 0 ? url : ""}` }));
      st.addDocumento({ titulo: i === 0 ? `Aula 01 · ${longo}` : i === 1 ? "Apostila_consolidada_direito_administrativo_e_constitucional_versao_final_revisada_2026.pdf" : `Aula ${i + 1} · Material sintético`, texto: paginas.map((p) => p.texto).join("\n\n"), topicoIds: i === 0 ? tops.slice(0, 5).map((x) => x.id) : [t(i)], disciplinaId: tops[i % tops.length].disciplinaId, origem: "importado", paginas });
    }
    for (let i = 0; i < 12; i++) st.addIndicacao({ tipo: "lei", modo: "memoria", topicoId: t(i), semTarefa: true, referencia: `Art. ${i + 1}, Lei Sintética de Teste e Consolidação nº 99.999/2026`, nomeJuridico: i % 3 ? "Rubrica sintética" : longo, estrutura: [{ nivel: 1, rotulo: "Livro I", titulo: "Parte geral sintética" }, { nivel: 2, rotulo: "Título II", titulo: longo }, { nivel: 3, rotulo: "Capítulo III", titulo: "Dos prazos" }], favorito: i % 4 === 0, texto: `Art. ${i + 1}. ${par.repeat(2)}\n§ 1º ${par}\nI - ${par}\nII - consultar ${url};\n§ 2º ${par}` });
    for (let i = 0; i < 4; i++) st.addIndicacao({ tipo: "lei", modo: "meta", metaLeitura: true, topicoId: t(i), referencia: `Lei Sintética de Teste e Consolidação nº 99.999/2026, arts. ${i * 10 + 1} a ${i * 10 + 10}` });
    for (let i = 0; i < 8; i++) st.addIndicacao({ tipo: "juris", modo: "memoria", topicoId: t(i), semTarefa: true, tribunal: i % 2 ? "STJ" : "STF", categoria: i % 2 ? "Tema repetitivo" : "Súmula", referencia: `Enunciado sintético ${i + 1}`, ramo: "Direito Sintético", assunto: i % 3 ? "Assunto curto" : longo, texto: par.repeat(3) });
    for (let i = 0; i < 12; i++) st.addFlashcard({ topicoId: t(i), frente: i === 0 ? `${longo}: ${par.repeat(3)}` : i === 1 ? `O que diz ${url}?` : `Pergunta sintética ${i + 1}?`, verso: i < 2 ? par.repeat(5) : `Resposta sintética ${i + 1}.`, ...(i % 4 === 3 ? { tipo: "afirmacao", gabaritoCerto: true } : {}) });
    st.addFlashcard({ topicoId: ext, frente: `${longo}: ${par.repeat(2)}${url}`, verso: `${par.repeat(5)}${url}` });
    const meta = { banca: "Banca Sintética de Concursos e Avaliações", ano: 2026, orgao: "Tribunal Sintético de Justiça do Estado de Teste", assunto: longo, nivel: "dificil" };
    for (let i = 0; i < 6; i++) {
      if (i === 0) window.__topicoExtenso = ext;
      st.addQuestao({ ...meta, topicoId: i ? t(i) : ext, enunciado: `${longo}. ${par.repeat(4)}${i === 0 ? url : ""}`, alternativas: ["A", "B", "C", "D", "E"].map((l) => `Alternativa ${l}: ${par}${i === 0 && l === "C" ? url : ""}`), gabarito: 1, justificativa: par.repeat(3) });
      st.addQuestaoCE({ ...meta, topicoId: i ? t(i) : ext, enunciado: `${par.repeat(3)}${i === 0 ? url : ""}`, certo: i % 2 === 0, justificativa: par.repeat(2) });
    }
    st.addMapaMental({ titulo: longo, topicoId: t(0), origem: "manual", arvore: { titulo: longo, ramos: [1, 2, 3, 4].map((n) => ({ titulo: `Ramo sintético ${n}`, ramos: [{ titulo: par.trim(), ramos: [] }] })) } });
    st.addResumo({ titulo: longo, topicoId: t(0), conteudoHTML: `<h2>${longo}</h2><p>${par.repeat(6)}</p><p>${url}</p>` });
  });
  await page.waitForTimeout(400);
}

// Estados preenchidos: [nome, rota, preparar(página)]. «preparar» usa clique real.
const clicar = (...sels) => async (p) => { for (const s of sels) { await p.locator(s).first().click(); await p.waitForTimeout(450); } await p.mouse.move(0, 0); await p.waitForTimeout(200); };
const extenso = (rota, ...sels) => async (p) => { await p.evaluate((r) => window.app.navigate(r, { topicoId: window.__topicoExtenso }), rota); await p.waitForTimeout(400); await clicar(...sels)(p); };
const FOCO = '[data-action="praticar-agora"], [data-action="entrar-foco"]';
export const ESTADOS = [
  ["materiais", "documentos", null],
  ["materiais-lista", "documentos", clicar('[data-action="doc-agrupar"][data-v="nenhum"]')],
  ["materiais-aberto", "documentos", clicar('.lista-docs [data-action="abrir"]')],
  ["leiseca-ler", "leiseca", clicar('[data-action="modo"][data-modo="ler"]')],
  ["leiseca-artigos", "leiseca", clicar('[data-action="modo"][data-modo="ler"]', '[data-action="abrir-lei"]')],
  ["leiseca-estudar", "leiseca", clicar('[data-action="modo"][data-modo="estudar"]')],
  ["leiseca-metas", "leiseca", clicar('[data-action="modo"][data-modo="metas"]')],
  ["jurisprudencia", "jurisprudencia", clicar('[data-action="modo"][data-modo="ler"]')],
  ["flashcards-todos", "flashcards", clicar('[data-action="toggle-lista"]')],
  ["questoes", "pratica", null],
  ["questoes-ce", "pratica-ce", null],
  ["flashcards", "flashcards", extenso("flashcards")],
  ["flashcards-verso", "flashcards", extenso("flashcards", '[data-action="revelar"]')],
  ["flashcards-foco", "flashcards", extenso("flashcards", FOCO)],
  ["questoes-foco", "pratica", extenso("pratica", FOCO)],
  ["questoes-ce-foco", "pratica-ce", extenso("pratica-ce", FOCO)],
  ["mapas", "mapas", null],
  ["caderno", "resumos", null],
];

// O que sai da largura. lateral: a tela ou a página rola para o lado. cortado: texto ou controle que
// passa da borda do conteúdo (ou da janela) ou é cortado por um bloco que não rola nem usa reticências.
export const medirCorte = () => {
  const foco = document.querySelector(".fc-foco"), c = foco || document.querySelector(".content"), b = c.getBoundingClientRect();
  const lim = Math.min(b.left + c.clientWidth, innerWidth), ini = Math.max(b.left, 0), cortado = [];
  for (const e of c.querySelectorAll("*")) {
    const temTexto = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!(temTexto || e.matches("button, input, select, textarea, svg")) || e.closest("svg") !== (e.matches("svg") ? e : null)) continue;
    if (!e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) continue;
    let rs; if (temTexto) { const g = document.createRange(); g.selectNodeContents(e); rs = [...g.getClientRects()]; } else rs = [e.getBoundingClientRect()];
    rs = rs.filter((q) => q.width > 1 && q.height > 1); if (!rs.length) continue;
    const L = Math.min(...rs.map((q) => q.left)), R = Math.max(...rs.map((q) => q.right));
    let dir = lim, esq = ini, livre = false;
    for (let a = e; a && a !== c; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (/auto|scroll/.test(s.overflowX) || s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none" || s.position === "fixed" || s.clipPath !== "none") { livre = true; break; }
      if (s.overflowX !== "visible") { const q = a.getBoundingClientRect(); dir = Math.min(dir, q.right); esq = Math.max(esq, q.left); }
    }
    if (!livre && (R > dir + 1.5 || L < esq - 1.5)) cortado.push(`${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(" ")[0]} «${e.textContent.trim().slice(0, 30)}» ${Math.round(Math.max(R - dir, esq - L))}px`);
  }
  // Bloco grande que rola para o lado por dentro (ex.: o palco do modo foco) também é rolagem lateral;
  // faixas e tabelas estreitas em altura, feitas para rolar, não.
  let dentro = 0;
  for (const e of c.querySelectorAll("*")) if (e.clientWidth > innerWidth * 0.6 && e.clientHeight > innerHeight * 0.35 && e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) { dentro = Math.max(dentro, e.scrollWidth - e.clientWidth); cortado.push(`rola por dentro: .${e.className} ${e.scrollWidth - e.clientWidth}px`); }
  return { lateral: Math.max(dentro, c.scrollWidth - c.clientWidth, document.documentElement.scrollWidth - innerWidth), cortado: [...new Set(cortado)].slice(0, 6) };
};

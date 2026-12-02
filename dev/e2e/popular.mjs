export async function popular(page) {
  await page.evaluate(() => {
    const st = window.app.store; const s = st.get();
    s.meta.onboarded = true;
    s.concurso = { nome: "Concurso sintético", dataProva: "2027-06-01" };
    const discs = { "Direito Civil": ["Responsabilidade civil", "Contratos em espécie", "Prescrição e decadência"],
      "Direito Processual Civil": ["Tutela provisória", "Recursos", "Cumprimento de sentença"],
      "Direito Constitucional": ["Direitos fundamentais", "Controle de constitucionalidade"],
      "Direito Penal": ["Teoria do crime", "Crimes contra o patrimônio"] };
    const tops = [];
    for (const [dn, ts] of Object.entries(discs)) { const d = st.addDisciplina(dn, true); for (const tn of ts) tops.push(st.addTopico(d.id, tn, true)); }
    // questões e tentativas (aproveitamento real, não zero)
    tops.forEach((t, i) => { for (let k = 0; k < 6; k++) { const q = st.addQuestao({ topicoId: t.id, enunciado: `Questão sintética ${i}-${k}`, alternativas: ["certo", "errado"], gabarito: 0 }); if (q && k < 4) st.registrarTentativa({ questaoId: q.id, escolha: (i + k) % 3 ? 0 : 1, tempoSeg: 60 }); } });
    // sessões em dias anteriores e hoje
    // Data LOCAL (o app usa a local): com toISOString (UTC), depois das 21h de Brasília o «hoje» virava amanhã.
    const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    for (let dd = 0; dd < 5; dd++) { const d = new Date(); d.setDate(d.getDate() - dd); st.registrarSessao({ fase: "E", topicoId: tops[dd % tops.length].id, tempoSeg: 2700, data: iso(d) }); }
    st.setConfig({ metaDiariaMin: 120, metaSemanalMin: 600, dispDiariaMin: 120 });
    // semana: tarefas datadas (algumas concluídas), avulsas e rotina
    const sem = st.semanaAtual(); const hoje = iso(new Date());
    const cat = ["Materiais", "Lei Seca", "Jurisprudência", "Prática", "Revisão"];
    sem.forEach((d, i) => { for (let k = 0; k < (i % 3) + 1; k++) { const t = tops[(i + k) % tops.length]; const m = st.addMissao({ titulo: `${cat[(i + k) % 5]} — ${t.nome}`, topicoId: t.id, categoria: cat[(i + k) % 5], data: d, estimMin: 50, origem: "manual" }); if (d < hoje && k === 0) st.toggleMissao(m.id); } });
    st.addMissao({ titulo: "Ler súmulas novas do STJ", categoria: "Jurisprudência", origem: "manual" });
    st.addMissao({ titulo: "Organizar caderno de erros de Penal", categoria: "Revisão", origem: "manual" });
    st.addRotina({ titulo: "Lei seca — CF/88", dia: 6, categoria: "Lei Seca", estimMin: 40 });
    st.addLembrete("Pagar inscrição do concurso", hoje);
    // plano do Mentor persistido (como se a IA tivesse respondido): mostra a tela com recomendações
    st.setConfig({ mentorUltimaAnalise: new Date().toISOString(), mentorPlano: {
      analise: "Seu acerto em Processo Civil caiu nas últimas duas semanas, puxado por Tutela provisória. Civil está estável. Há revisões acumulando em Constitucional.",
      atencao: ["Tutela provisória com acerto abaixo de 50%", "Três revisões atrasadas em Constitucional"],
      melhorar: ["Alternar teoria e questões no mesmo bloco"],
      acoes: { metas: null,
        missoes: [
          { titulo: "Resolver 15 questões de Tutela provisória", categoria: "Prática", topico: "Tutela provisória", porque: "Acerto de 33% nas últimas 6 questões do tópico." },
          { titulo: "Revisar Controle de constitucionalidade", categoria: "Revisão", topico: "Controle de constitucionalidade", porque: "Revisão vencida há 4 dias." },
          { titulo: "Ler arts. 294 a 311 do CPC", categoria: "Lei Seca", topico: "Tutela provisória", porque: "Base legal do tópico com mais erros." } ],
        flashcards: [], questoes: [], erros: [], resumos: [],
        indicacoes: [{ tipo: "lei", referencia: "arts. 300 a 302, CPC", topico: "Tutela provisória" }] } } });
    st.setConfig({});
  });
  await page.waitForTimeout(1500);
}

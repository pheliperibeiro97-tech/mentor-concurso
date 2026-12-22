// Frente 73: os dois editais de teste (pequeno e grande sintético), comuns às capturas e aos e2e.
// Rodam DENTRO da página: page.evaluate(montarPequeno) depois de `popular`; page.evaluate(montarGrande) sozinho.
// Edital pequeno: o de `popular` + 6 aulas, 2 tópicos concluídos e pesos variados (inclui «mais cai» sem %).
export function montarPequeno() {
  const st = window.app.store; const s = st.get(); const T = (n) => s.topicos.find((t) => t.nome === n);
  const D = (n) => s.disciplinas.find((d) => d.nome === n);
  const mk = (disc, nome, tops) => { st.addAula(nome, D(disc).id); const a = st.get().aulas.at(-1); st.setAulaTopicos(a.id, tops.map((x) => T(x).id)); };
  mk("Direito Civil", "Aula 00 - Introdução e responsabilidade civil", ["Responsabilidade civil"]);
  mk("Direito Civil", "Aula 01 - Contratos em espécie I", ["Contratos em espécie", "Prescrição e decadência"]);
  mk("Direito Processual Civil", "Aula 01 - Tutela provisória", ["Tutela provisória"]);
  mk("Direito Processual Civil", "Aula 02 - Recursos e cumprimento", ["Recursos", "Cumprimento de sentença"]);
  mk("Direito Constitucional", "Aula 01 - Direitos fundamentais", ["Direitos fundamentais"]);
  mk("Direito Penal", "Aula 01 - Teoria do crime", ["Teoria do crime"]);
  st.toggleTopicoConcluido(T("Responsabilidade civil").id);
  st.toggleTopicoConcluido(T("Recursos").id);
  T("Recursos").peso = 95; T("Tutela provisória").peso = 85; T("Teoria do crime").peso = 60;
  T("Direitos fundamentais").maisCai = true; // «mais cai» sem %: o caso do A2
  st.setConfig({});
}

// Edital grande: 10 disciplinas × 40 tópicos de nomes longos (400), 6 aulas por disciplina (60),
// cada aula com 4 a 8 tópicos e o nome longo do cursinho; ~1/6 concluídos; relevância variada.
export function montarGrande() {
  const st = window.app.store; const s = st.get();
  s.meta.onboarded = true;
  s.concurso = { nome: "Concurso sintético grande", dataProva: "2027-06-01" };
  const discs = ["Direito Civil", "Direito Processual Civil", "Direito Constitucional", "Direito Penal", "Direito Processual Penal",
    "Direito Administrativo", "Direito Tributário", "Direito Empresarial", "Direito do Consumidor", "Direito da Criança e do Adolescente"];
  const temas = ["Disposições gerais e princípios informadores", "Competência, atribuições e limites da atuação", "Prazos, prescrição, decadência e preclusão",
    "Responsabilidade, sanções e efeitos do descumprimento", "Procedimentos especiais previstos na legislação extravagante", "Jurisprudência consolidada dos tribunais superiores sobre o tema"];
  const tops = [];
  discs.forEach((dn, di) => {
    const d = st.addDisciplina(dn, true);
    for (let k = 0; k < 40; k++) {
      const nome = `${k + 1}. ${temas[k % temas.length]} em ${dn.replace("Direito ", "").toLowerCase()}: ${k % 3 ? "regime jurídico, hipóteses de cabimento, requisitos e consequências práticas" : "conceito"}${k % 5 === 0 ? " · natureza jurídica · classificação doutrinária · entendimento do STJ e do STF" : ""}`;
      const t = st.addTopico(d.id, nome, true); tops.push(t);
      const r = (di * 40 + k) % 9;
      if (r === 0) t.peso = 95; else if (r === 1) t.peso = 70; else if (r === 2) t.peso = 40; else if (r === 3) t.peso = 15; else if (r === 4) t.maisCai = true; else if (r === 5) t.naoCai = true;
      if ((di * 40 + k) % 6 === 0) t.concluido = true;
    }
  });
  // questões e tentativas em parte dos tópicos (aproveitamento real)
  tops.forEach((t, i) => { if (i % 4) return; for (let k = 0; k < 5; k++) { const q = st.addQuestao({ topicoId: t.id, enunciado: `Questão sintética G${i}-${k}`, alternativas: ["certo", "errado"], gabarito: 0 }); if (q && k < 4) st.registrarTentativa({ questaoId: q.id, escolha: (i + k) % 3 ? 0 : 1, tempoSeg: 60 }); } });
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  for (let dd = 0; dd < 8; dd++) { const d = new Date(); d.setDate(d.getDate() - dd); st.registrarSessao({ fase: "E", topicoId: tops[dd * 37].id, tempoSeg: 2700, data: iso(d) }); }
  const ds = st.get().disciplinas;
  ds.forEach((d, di) => {
    const dt = tops.filter((t) => t.disciplinaId === d.id);
    for (let a = 0; a < 6; a++) {
      st.addAula(`Aula ${String(a).padStart(2, "0")} - ${d.nome}: ${temas[a % temas.length].toLowerCase()} (parte ${a + 1} de 6, com exercícios comentados)`, d.id);
      const au = st.get().aulas.at(-1); const n = 4 + ((di + a) % 5);
      st.setAulaTopicos(au.id, dt.slice(a * 6, a * 6 + n).map((t) => t.id));
    }
  });
  st.setConfig({});
}

// E7 (A18): os três tipos de texto do «Adicionar ao edital». Numerado: cada item é um ponto do edital.
// Corrido: frases soltas. Misto: uma disciplina de cada jeito.
export const TEXTO_NUMERADO = `DIREITO CIVIL
1. Pessoas naturais. Capacidade. Direitos da personalidade.
2. Pessoas jurídicas. Constituição. Desconsideração da personalidade jurídica.
3. Bens. Classificação. Bens públicos.
4. Negócio jurídico. Defeitos. Invalidade.
DIREITO PENAL
1. Aplicação da lei penal. Tempo e lugar do crime.
2. Crime. Tipicidade. Ilicitude. Culpabilidade.
3. Concurso de pessoas. Autoria e participação.`;
export const TEXTO_CORRIDO = `DIREITO ADMINISTRATIVO
Princípios da administração pública. Atos administrativos. Licitações e contratos. Servidores públicos.
DIREITO CONSTITUCIONAL
Direitos fundamentais. Organização do Estado. Controle de constitucionalidade.`;
export const TEXTO_MISTO = `DIREITO TRIBUTÁRIO
Sistema tributário nacional. Limitações ao poder de tributar. Impostos da União.
DIREITO EMPRESARIAL
1. Empresário. Registro. Escrituração.
2. Sociedades. Tipos societários. Desconsideração.
3. Títulos de crédito. Letra de câmbio. Cheque.`;
export const TEXTO_OFICIAL = `DIREITO CIVIL
Pessoas naturais; Prescrição e decadência; Contratos em espécie; Direito de família
DIREITO PENAL
Teoria do crime; Penas; Crimes contra a pessoa`;

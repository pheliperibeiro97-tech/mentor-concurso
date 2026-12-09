// Dados sintéticos da tela do Mentor: o populador geral (popular.mjs) e, por cima, questões
// datadas nas duas últimas quinzenas (para o acerto e a tendência), revisões vencidas e uma
// proposta da semana com tarefas, flashcards, questões, resumo, anotação e leitura.
// Datas relativas ao «hoje» da página (use o relógio do Playwright para fixá-lo).
//   amostra: "cheia" (tendência de queda em Constitucional) | "pouca" (11 questões no total)
//   flashcards: "uma" (todos de Prescrição: um baralho) | "varias" (duas disciplinas) | "nenhuma" (sem tópico)
import { popular } from "./popular.mjs";

export async function popularMentor(page, { amostra = "cheia", flashcards = "uma", plano = true } = {}) {
  await popular(page);
  await page.evaluate(({ amostra, flashcards, plano }) => {
    const st = window.app.store; const s = st.get();
    const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const diasAtras = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(10, 0, 0, 0); return d; };
    const top = (nome) => s.topicos.find((t) => t.nome === nome);
    const controle = top("Controle de constitucionalidade");
    // Questões datadas: quinzena atual (0 a 13 dias) e anterior (14 a 27 dias).
    const lote = (n, acertos, de, ate) => {
      for (let k = 0; k < n; k++) {
        const q = st.addQuestao({ topicoId: controle.id, enunciado: `Controle sintética ${de}-${k}`, alternativas: ["certo", "errado"], gabarito: 0 });
        const t = st.registrarTentativa({ questaoId: q.id, escolha: k < acertos ? 0 : 1, tempoSeg: 60 });
        t.data = diasAtras(de + (k % (ate - de + 1))).toISOString();
      }
    };
    if (amostra === "pouca") {
      s.tentativas = [];
      lote(7, 4, 0, 13);
      lote(4, 3, 14, 27);
    } else {
      lote(41, 22, 0, 13); // 54%
      lote(38, 25, 14, 27); // 66%
    }
    // Revisões vencidas: três tópicos, a mais antiga há 6 dias.
    [["Direitos fundamentais", 6], ["Recursos", 3], ["Teoria do crime", 2]].forEach(([nome, n]) => {
      const t = top(nome); st.agendarRevisaoTopico(t.id);
      const r = s.revisoesTopico.find((x) => x.topicoId === t.id); r.proxima = iso(diasAtras(n));
    });
    const fcTop = flashcards === "nenhuma" ? ["", "", "", ""] : flashcards === "varias" ? ["Prescrição e decadência", "Prescrição e decadência", "Controle de constitucionalidade", "Controle de constitucionalidade"] : ["Prescrição e decadência", "Prescrição e decadência", "Prescrição e decadência", "Prescrição e decadência"];
    const proposta = !plano ? null : {
      analise: "Controle de constitucionalidade caiu nas duas últimas quinzenas e puxa Constitucional para baixo. Há três revisões vencidas. Civil está estável, mas Prescrição concentra erros recentes.",
      atencao: ["Controle de constitucionalidade com acerto de 54%", "Três revisões vencidas"],
      melhorar: ["Alternar teoria e questões no mesmo bloco"],
      prioridades: [
        { titulo: "Reforçar Controle de constitucionalidade", motivo: "acerto caiu mais de 10 pontos nesta quinzena" },
        { titulo: "Pôr em dia as 3 revisões vencidas", motivo: "a mais antiga venceu há 6 dias" },
        { titulo: "4 flashcards de Prescrição", motivo: "tema com mais erros recentes em Civil" },
      ],
      acoes: { metas: null,
        missoes: [
          { titulo: "Controle de constitucionalidade: teoria", categoria: "Materiais", topico: "Controle de constitucionalidade", dia: "qua", minutos: 50, porque: "Acerto caiu mais de 10 pontos nesta quinzena." },
          { titulo: "Simulado curto de Constitucional", categoria: "Prática", topico: "Controle de constitucionalidade", dia: "qui", minutos: 40, porque: "Medir a queda depois da teoria." },
          { titulo: "Questões de controle concentrado", categoria: "Prática", topico: "Controle de constitucionalidade", dia: "sex", minutos: 30, porque: "Fixar a teoria com prática." },
          { titulo: "Revisar Direitos fundamentais", categoria: "Revisão", topico: "Direitos fundamentais", dia: "qui", minutos: 20, porque: "Revisão vencida há 6 dias." },
          { titulo: "Revisar Recursos e Teoria do crime", categoria: "Revisão", topico: "Recursos", dia: "sab", minutos: 30, porque: "Duas revisões vencidas nesta semana." },
        ],
        flashcards: fcTop.map((t, i) => ({ frente: `Prescrição sintética ${i + 1}: qual o efeito da causa ${i + 1}?`, verso: `Resposta sintética ${i + 1}.`, topico: t })),
        questoes: [
          { enunciado: "Questão sintética A sobre controle concentrado.", alternativas: ["a", "b", "c", "d"], correta: 1, topico: "Controle de constitucionalidade" },
          { enunciado: "Questão sintética B sobre controle difuso.", alternativas: ["a", "b", "c", "d"], correta: 2, topico: "Controle de constitucionalidade" },
        ],
        erros: [{ descricao: "Confundir efeito erga omnes com vinculante", correto: "Sintético: são efeitos distintos.", topico: "Controle de constitucionalidade", motivo: "Pegadinha" }],
        resumos: [{ titulo: "Seus erros de Constitucional", conteudo: "Síntese sintética dos erros recentes de controle de constitucionalidade.", topico: "Controle de constitucionalidade" }],
        indicacoes: [{ tipo: "lei", referencia: "art. 102, I, a, CF", topico: "Controle de constitucionalidade" }] } };
    st.setConfig({ mentorUltimaAnalise: plano ? diasAtras(2).toISOString() : null, mentorPlano: proposta, mentorPlanoVisto: "" });
  }, { amostra, flashcards, plano });
  await page.waitForTimeout(300);
}

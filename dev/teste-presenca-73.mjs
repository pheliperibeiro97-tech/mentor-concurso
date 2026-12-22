// Frente 73, E11 (M10): projeção até a prova e o `concluidoEm`. node dev/teste-presenca-73.mjs
import assert from "node:assert/strict";
import { definirConcluido, projecaoEdital, textoProjecao, MIN_HISTORICO_DIAS } from "../src/projecao.js";
import { concluirAulaEm, desconcluirAulaEm } from "../src/aula-concluida.js";
import { mesclar } from "../src/mesclagem.js";

const HOJE = "2026-12-22";
const diaAtras = (n) => new Date(Date.parse(HOJE + "T12:00:00") - n * 86400000).toISOString();
const tops = (n, feitos = []) => Array.from({ length: n }, (_, i) => {
  const f = feitos.find((x) => x.i === i);
  return { id: "t" + i, nome: "T" + i, concluido: !!f, ...(f && f.dias != null ? { concluidoEm: diaAtras(f.dias) } : {}) };
});

// definirConcluido: grava a data ao concluir, null ao reabrir, não mexe em quem já está no estado pedido.
{
  const t = { id: "a", concluido: false };
  assert.equal(definirConcluido(t, true, "2026-12-01T10:00:00.000Z"), true);
  assert.deepEqual([t.concluido, t.concluidoEm], [true, "2026-12-01T10:00:00.000Z"]);
  assert.equal(definirConcluido(t, true, "2026-12-20T10:00:00.000Z"), false, "concluir de novo não muda a data");
  assert.equal(t.concluidoEm, "2026-12-01T10:00:00.000Z");
  assert.equal(definirConcluido(t, false), true);
  assert.deepEqual([t.concluido, t.concluidoEm], [false, null]);
}
// A aula concluída grava a data dos tópicos que ela conclui (E5 + E11).
{
  const st = { aulas: [{ id: "au", topicoIds: ["x", "y"] }], topicos: [{ id: "x", concluido: false }, { id: "y", concluido: true, concluidoEm: "2026-11-01T00:00:00.000Z" }] };
  concluirAulaEm(st, "au", { topicos: ["x", "y"], agora: "2026-12-22T09:00:00.000Z" });
  assert.equal(st.topicos[0].concluidoEm, "2026-12-22T09:00:00.000Z");
  assert.equal(st.topicos[1].concluidoEm, "2026-11-01T00:00:00.000Z", "quem já estava concluído mantém a data");
  desconcluirAulaEm(st, "au", { topicos: ["x"] });
  assert.deepEqual([st.topicos[0].concluido, st.topicos[0].concluidoEm], [false, null]);
}

// Sem histórico (concluídos antigos, sem data): só o necessário por semana até a prova.
{
  const p = projecaoEdital({ topicos: tops(100, [{ i: 0 }, { i: 1 }]), hoje: HOJE, dataProva: "2027-03-22" }); // 90 dias
  assert.equal(p.ritmoSemana, null);
  assert.equal(p.necessarioSemana, Math.ceil(98 / (90 / 7)));
  assert.equal(textoProjecao(p), `Para concluir o edital até a prova (22/03/2027), são ${p.necessarioSemana} tópicos por semana.`);
}
// Histórico curto (menos de MIN_HISTORICO_DIAS): ainda sem ritmo.
{
  const p = projecaoEdital({ topicos: tops(50, [{ i: 0, dias: MIN_HISTORICO_DIAS - 2 }, { i: 1, dias: 1 }]), hoje: HOJE, dataProva: "2027-03-22" });
  assert.equal(p.ritmoSemana, null);
}
// Com ritmo: 12 tópicos nas últimas 4 semanas = 3 por semana. 100 tópicos, 20 feitos, prova em 90 dias.
{
  const feitos = Array.from({ length: 20 }, (_, i) => ({ i, dias: i < 12 ? 2 + i * 2 : 40 + i }));
  const p = projecaoEdital({ topicos: tops(100, feitos), hoje: HOJE, dataProva: "2027-03-22" });
  assert.equal(p.ritmoSemana, 3);
  assert.equal(p.pctProjetado, Math.round(((20 + 3 * (90 / 7)) / 100) * 100));
  assert.equal(textoProjecao(p), `No ritmo atual (3 tópicos por semana), você conclui ${p.pctProjetado}% do edital até a prova (22/03/2027). Para 100%, são ${Math.ceil(80 / (90 / 7))} tópicos por semana.`);
}
// Ritmo que chega antes da prova.
{
  const feitos = Array.from({ length: 28 }, (_, i) => ({ i, dias: 1 + i * 0.9 }));
  const p = projecaoEdital({ topicos: tops(40, feitos), hoje: HOJE, dataProva: "2027-06-01" });
  assert.ok(p.fimNoRitmo < "2027-06-01");
  assert.match(textoProjecao(p), /^No ritmo atual \(\d+ tópicos por semana\), você conclui o edital em \d{2}\/\d{2}\/\d{4}, antes da prova\.$/);
}
// Sem data da prova: com ritmo, a data em que termina; sem ritmo, nada.
{
  const feitos = Array.from({ length: 8 }, (_, i) => ({ i, dias: 2 + i * 3 }));
  const p = projecaoEdital({ topicos: tops(40, feitos), hoje: HOJE });
  assert.match(textoProjecao(p), /^No ritmo atual \(2 tópicos por semana\), você conclui o edital em \d{2}\/\d{2}\/\d{4}\.$/);
  assert.equal(textoProjecao(projecaoEdital({ topicos: tops(40), hoje: HOJE })), "");
}
// Histórico longo, mas nada nas últimas semanas: diz isso, com o necessário.
{
  const p = projecaoEdital({ topicos: tops(30, [{ i: 0, dias: 60 }, { i: 1, dias: 50 }]), hoje: HOJE, dataProva: "2027-01-22" });
  assert.equal(p.ritmoSemana, 0);
  assert.match(textoProjecao(p), /^Nenhum tópico concluído nas últimas semanas\. Para concluir o edital até a prova \(22\/01\/2027\), são \d+ tópicos por semana\.$/);
}
// Nada a projetar: tudo concluído; prova já passou; edital vazio.
{
  assert.equal(textoProjecao(projecaoEdital({ topicos: tops(3, [{ i: 0 }, { i: 1 }, { i: 2 }]), hoje: HOJE, dataProva: "2027-03-01" })), "");
  assert.equal(textoProjecao(projecaoEdital({ topicos: tops(3), hoje: HOJE, dataProva: "2026-12-01" })), "");
  assert.equal(textoProjecao(projecaoEdital({ topicos: [], hoje: HOJE, dataProva: "2027-03-01" })), "");
}
// Concordância: «é 1 tópico por semana».
{
  const p = projecaoEdital({ topicos: tops(12, [{ i: 0 }, { i: 1 }, { i: 2 }, { i: 3 }, { i: 4 }, { i: 5 }, { i: 6 }, { i: 7 }]), hoje: HOJE, dataProva: "2027-03-22" });
  assert.equal(textoProjecao(p), "Para concluir o edital até a prova (22/03/2027), é 1 tópico por semana.");
}
// Menos de um tópico por semana.
{
  const p = projecaoEdital({ topicos: tops(400, [{ i: 0, dias: 3 }, { i: 1, dias: 20 }]), hoje: HOJE, dataProva: "2030-01-01" });
  assert.match(textoProjecao(p), /menos de 1 tópico por semana/);
}

// Mesclagem: dois aparelhos concluem tópicos diferentes; um reabre um terceiro. Tudo fica.
{
  const t0 = "2026-12-20T10:00:00.000Z";
  const base = { modificadoEm: t0, topicos: [{ id: "a", concluido: false }, { id: "b", concluido: false }, { id: "c", concluido: true, concluidoEm: "2026-12-01T00:00:00.000Z" }] };
  const local = JSON.parse(JSON.stringify(base)); local.modificadoEm = "2026-12-21T10:00:00.000Z";
  definirConcluido(local.topicos[0], true, "2026-12-21T09:00:00.000Z");
  definirConcluido(local.topicos[2], false);
  const remoto = JSON.parse(JSON.stringify(base)); remoto.modificadoEm = "2026-12-21T11:00:00.000Z";
  definirConcluido(remoto.topicos[1], true, "2026-12-21T10:30:00.000Z");
  const r = mesclar({ base, local, remoto });
  const m = new Map(r.estado.topicos.map((t) => [t.id, t]));
  assert.deepEqual([m.get("a").concluido, m.get("a").concluidoEm], [true, "2026-12-21T09:00:00.000Z"]);
  assert.deepEqual([m.get("b").concluido, m.get("b").concluidoEm], [true, "2026-12-21T10:30:00.000Z"]);
  assert.deepEqual([m.get("c").concluido, m.get("c").concluidoEm], [false, null]);
}
console.log("OK: projeção até a prova (sem histórico, histórico curto, ritmo, antes da prova, sem data, parado, nada a projetar) e concluidoEm (✓, aula, mesclagem)");

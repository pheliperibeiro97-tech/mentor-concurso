// Especificação executável da mesclagem em 3 vias (src/mesclagem.js), Onda 1 da reconstrução.
// Cada bloco responde a uma das perguntas que a revisão externa de 29/11/2026 fez ao plano.
// Puro, em memória, com dados sintéticos.
//
// Uso: node dev/teste-mesclagem.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const { mesclar, JANELA_EXCLUSAO_DIAS } = await import(pathToFileURL(resolve(aqui, "..", "src/mesclagem.js")).href);

const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const clone = (o) => JSON.parse(JSON.stringify(o));
const T0 = "2026-11-28T09:00:00.000Z";
const em = (min) => new Date(Date.parse(T0) + min * 60000).toISOString();
const snap = (perfil, quando = T0, extra = {}) => ({ modificadoEm: quando, config: { tema: "claro" }, perfis: [perfil], ...extra, _sync: { app: "mentor-concurso", versao: 1, atualizadoEm: quando, dispositivo: "x" } });
const perfilBase = () => ({
  id: "p1", nome: "TJSP",
  disciplinas: [{ id: "d1", nome: "Civil" }],
  topicos: [{ id: "t1", disciplinaId: "d1", nome: "Contratos", status: "estudando" }, { id: "t2", disciplinaId: "d1", nome: "Posse", status: "nao" }],
  questoes: Array.from({ length: 5 }, (_, i) => ({ id: "q" + i, enunciado: "questão " + i, topicoId: "t1" })),
  sessoes: [{ id: "s0", tempoSeg: 1800, topicoId: "t1" }],
  resumos: [{ id: "r1", titulo: "Contratos", html: "x".repeat(300) }],
  flashcards: [{ id: "f1", frente: "a", verso: "b", sm2: { intervalo: 3, dueDate: "2026-12-01", ease: 2.5 } }],
});
const P = (s) => s.perfis[0];
const tem = (lista, id) => (lista || []).some((x) => x.id === id);
const acha = (lista, id) => (lista || []).find((x) => x.id === id);
const mesclarCom = (base, local, remoto, agora = em(60)) => mesclar({ base, local, remoto, agora });

// 1) Ancestral comum: com a base, o que cada lado criou entra (o defeito A1).
{
  const base = snap(perfilBase());
  const pc = clone(base); P(pc).questoes.push({ id: "q-pc", enunciado: "criada offline no PC" }); pc._sync.atualizadoEm = em(10);
  const ipad = clone(base); P(ipad).sessoes.push({ id: "s-ipad", tempoSeg: 2700 }); ipad._sync.atualizadoEm = em(5);
  const r = mesclarCom(base, pc, ipad);
  ok(tem(P(r.estado).questoes, "q-pc") && tem(P(r.estado).sessoes, "s-ipad"), "1) o que cada aparelho criou entra no resultado");
  ok(r.conflitos.length === 0, "1) criar coisas diferentes não é conflito");
}

// 2) Criação × alteração × exclusão, cada uma detectada contra a base.
{
  const base = snap(perfilBase());
  const l = clone(base); P(l).questoes = P(l).questoes.filter((q) => q.id !== "q1"); // apagou q1
  const rm = clone(base); acha(P(rm).questoes, "q2").enunciado = "editada no remoto"; P(rm).questoes.push({ id: "q-novo", enunciado: "nova" });
  const r = mesclarCom(base, l, rm);
  ok(!tem(P(r.estado).questoes, "q1"), "2) apagada num lado e intocada no outro: fica apagada");
  ok(acha(P(r.estado).questoes, "q2").enunciado === "editada no remoto", "2) a edição do outro lado entra");
  ok(tem(P(r.estado).questoes, "q-novo"), "2) a criação do outro lado entra");
  ok(r.apagados.some((m) => m.id === "q1"), "2) a exclusão vira marca em _sync.apagados");
  ok((r.estado._sync.apagados || []).some((m) => m.id === "q1"), "2) a marca viaja no estado mesclado");
}

// 3) Campos diferentes do mesmo item: os dois entram, sem conflito.
{
  const base = snap(perfilBase());
  const l = clone(base); acha(P(l).topicos, "t1").status = "concluido";
  const rm = clone(base); acha(P(rm).topicos, "t1").nome = "Contratos em geral";
  const r = mesclarCom(base, l, rm);
  const t = acha(P(r.estado).topicos, "t1");
  ok(t.status === "concluido" && t.nome === "Contratos em geral", "3) campos diferentes do mesmo item: as duas edições ficam");
  ok(r.conflitos.length === 0, "3) e isso não é conflito");
}

// 4) Mesmo campo nos dois lados.
{
  const base = snap(perfilBase());
  // 4a) valor curto: vence o lado mais recente; fica registrado como automático.
  const l = clone(base); acha(P(l).topicos, "t2").status = "estudando"; l._sync.atualizadoEm = em(10);
  const rm = clone(base); acha(P(rm).topicos, "t2").status = "concluido"; rm._sync.atualizadoEm = em(20);
  const r = mesclarCom(base, l, rm);
  ok(acha(P(r.estado).topicos, "t2").status === "concluido", "4a) campo curto: vence o lado mais recente");
  ok(r.estado.conflitosSync?.some((c) => c.tipo === "campo" && c.resolvido), "4a) o caso fica registrado como resolvido automaticamente");
  // 4b) texto longo: nada se perde; o remoto vai para conflitosSync, pendente.
  const l2 = clone(base); acha(P(l2).resumos, "r1").html = "L".repeat(400);
  const r2s = clone(base); acha(P(r2s).resumos, "r1").html = "R".repeat(400); r2s._sync.atualizadoEm = em(30);
  const r2 = mesclarCom(base, l2, r2s);
  const c = r2.estado.conflitosSync?.find((x) => x.tipo === "texto");
  ok(acha(P(r2.estado).resumos, "r1").html === "L".repeat(400), "4b) texto longo: o local fica no lugar");
  ok(c && c.remoto === "R".repeat(400) && !c.resolvido, "4b) o texto remoto fica inteiro em conflitosSync, pendente");
  // 4c) objeto atômico (estado de revisão) não mistura campos dos dois lados.
  const l3 = clone(base); acha(P(l3).flashcards, "f1").sm2 = { intervalo: 7, dueDate: "2026-12-05", ease: 2.6 }; l3._sync.atualizadoEm = em(40);
  const r3s = clone(base); acha(P(r3s).flashcards, "f1").sm2 = { intervalo: 1, dueDate: "2026-11-29", ease: 2.3 }; r3s._sync.atualizadoEm = em(10);
  const sm = acha(P(mesclarCom(base, l3, r3s).estado).flashcards, "f1").sm2;
  ok(sm.intervalo === 7 && sm.dueDate === "2026-12-05" && sm.ease === 2.6, "4c) estado de revisão é atômico: vem inteiro de um lado só");
}

// 5) Relações: item apagado com referências vivas → relatado como órfão, nada apagado em cascata.
{
  const base = snap(perfilBase());
  const l = clone(base); P(l).topicos = P(l).topicos.filter((t) => t.id !== "t1");
  const r = mesclarCom(base, l, clone(base));
  ok(P(r.estado).questoes.length === 5, "5) apagar o tópico não apaga as questões dele");
  ok(r.orfaos.some((o) => o.ref === "t1" && o.campo === "topicoId"), "5) as referências ao tópico apagado são relatadas como órfãs");
}

// 6 e 8) Exclusões preservadas e sem ressurreição, inclusive num aparelho SEM base.
{
  const base = snap(perfilBase());
  const a = clone(base); P(a).questoes = P(a).questoes.filter((q) => q.id !== "q3"); a._sync.atualizadoEm = em(10);
  const nuvem = mesclarCom(base, a, clone(base)).estado; // A apagou q3 e subiu
  // Aparelho reinstalado, sem base, ainda com q3 igual ao que foi apagado:
  const semBase = mesclarCom(null, clone(base), nuvem);
  ok(!tem(P(semBase.estado).questoes, "q3"), "8) sem base, item apagado (e não editado) não ressuscita");
  // Sem base, mas q3 foi EDITADA aqui depois: fica, e vira conflito.
  const editado = clone(base); acha(P(editado).questoes, "q3").enunciado = "editada depois";
  const r = mesclarCom(null, editado, nuvem);
  ok(tem(P(r.estado).questoes, "q3"), "6) apagado num aparelho e editado noutro: o item fica");
  ok(r.estado.conflitosSync?.some((c) => c.tipo === "apagado-e-editado"), "6) e o caso vai para conflitosSync");
  // Marcas mais velhas que a janela são descartadas.
  const velha = clone(nuvem); velha._sync.apagados = [{ caminho: "x", id: "y", em: "2020-01-01T00:00:00.000Z", h: "0" }];
  ok(!mesclarCom(null, velha, velha).estado._sync.apagados.some((m) => m.id === "y"), `6) marca com mais de ${JANELA_EXCLUSAO_DIAS} dias é descartada`);
}

// Restaurar um backup traz de volta um item apagado, e ele NÃO é apagado de novo.
{
  const base0 = snap(perfilBase());
  const a = clone(base0); P(a).questoes = P(a).questoes.filter((q) => q.id !== "q4");
  const nuvem = mesclarCom(base0, a, clone(base0)).estado; // q4 apagada, com marca
  const restaurado = clone(nuvem); P(restaurado).questoes.push(clone(acha(P(base0).questoes, "q4")));
  const r = mesclarCom(nuvem, restaurado, nuvem); // base = nuvem (sem q4); local restaurou
  ok(tem(P(r.estado).questoes, "q4"), "restaurar: o item restaurado sobrevive à sincronização seguinte");
  ok(!(r.estado._sync.apagados || []).some((m) => m.id === "q4"), "restaurar: a marca de exclusão dele sai, senão outro aparelho o apagaria");
  ok(tem(P(mesclarCom(null, clone(base0), r.estado).estado).questoes, "q4"), "restaurar: um aparelho sem base também fica com ele");
}

// 7) Aparelho muito tempo offline (base mais velha que a janela): nada é apagado, vira pergunta.
{
  const antiga = snap(perfilBase(), "2026-01-01T00:00:00.000Z");
  const local = clone(antiga); P(local).questoes.push({ id: "q-antiga", enunciado: "só aqui" });
  const remoto = clone(antiga); remoto._sync.atualizadoEm = em(0);
  const r = mesclarCom(antiga, local, remoto);
  ok(tem(P(r.estado).questoes, "q-antiga"), "7) base velha: o que só existe aqui não é apagado");
  ok(r.perguntas.some((p) => p.tipo === "talvez-apagado" && p.caminho.endsWith("q-antiga")), "7) e vira pergunta 'talvez apagado nos outros aparelhos'");
}

// 9) Versões: campos desconhecidos (de um app mais novo) atravessam a mesclagem intactos.
{
  const base = snap(perfilBase());
  const l = clone(base); P(l).notas = [{ id: "n1", texto: "campo novo" }];
  const r = mesclarCom(base, l, clone(base));
  ok(tem(P(r.estado).notas, "n1"), "9) coleção que este aparelho não conhece passa sem perda");
}

// 10) Interrupção: refazer a mesma mesclagem dá o mesmo resultado (idempotente).
{
  const base = snap(perfilBase());
  const l = clone(base); P(l).questoes.push({ id: "qa", enunciado: "a" });
  const rm = clone(base); P(rm).sessoes.push({ id: "sb", tempoSeg: 60 });
  const r1 = mesclarCom(base, l, rm).estado;
  const r2 = mesclarCom(base, l, rm).estado;
  ok(JSON.stringify(r1) === JSON.stringify(r2), "10) a mesma mesclagem, refeita, dá exatamente o mesmo resultado");
  const r3 = mesclarCom(r1, r1, r1).estado;
  ok(JSON.stringify(P(r3)) === JSON.stringify(P(r1)), "10) mesclar o resultado com ele mesmo não muda nada");
}

// Três aparelhos em sequência: no fim, todos têm tudo.
{
  const base = snap(perfilBase());
  const dev = { A: { s: clone(base), b: clone(base) }, B: { s: clone(base), b: clone(base) }, C: { s: clone(base), b: clone(base) } };
  P(dev.A.s).questoes.push({ id: "qA", enunciado: "A" });
  P(dev.B.s).sessoes.push({ id: "sB", tempoSeg: 10 });
  P(dev.C.s).questoes = P(dev.C.s).questoes.filter((q) => q.id !== "q0");
  let nuvem = clone(base);
  const sync = (k, min) => { const d = dev[k]; d.s._sync.atualizadoEm = em(min); const m = mesclarCom(d.b, d.s, nuvem, em(min)).estado; nuvem = m; d.s = clone(m); d.b = clone(m); };
  sync("A", 1); sync("B", 2); sync("C", 3); sync("A", 4); sync("B", 5);
  for (const k of ["A", "B", "C"]) {
    const s = k === "C" ? nuvem : dev[k].s;
    ok(tem(P(s).questoes, "qA") && tem(P(s).sessoes, "sB") && !tem(P(s).questoes, "q0"), `3 aparelhos: ${k} termina com tudo (criações dos três, exclusão de C)`);
  }
}

// Perfis e objetos de configuração.
{
  const base = snap(perfilBase());
  const l = clone(base); l.perfis.push({ id: "p2", nome: "TRF", questoes: [] }); l.config.tema = "escuro";
  const rm = clone(base); rm.config.paleta = "contraste";
  const r = mesclarCom(base, l, rm);
  ok(tem(r.estado.perfis, "p2"), "perfil criado num aparelho chega ao outro");
  ok(r.estado.config.tema === "escuro" && r.estado.config.paleta === "contraste", "config: chaves diferentes dos dois lados se somam");
}

// Ordem: a local é preservada e os novos do remoto entram no fim.
{
  const base = snap(perfilBase());
  const rm = clone(base); P(rm).questoes.push({ id: "q-r", enunciado: "r" });
  const ids = P(mesclarCom(base, clone(base), rm).estado).questoes.map((q) => q.id);
  ok(ids.join() === "q0,q1,q2,q3,q4,q-r", "a ordem local é preservada e o item novo entra no fim");
}

// Sem remoto (cofre vazio): o local passa inteiro.
{
  const base = snap(perfilBase());
  ok(JSON.stringify(mesclar({ local: base, remoto: null }).estado) === JSON.stringify(base), "sem remoto, o resultado é o próprio local");
}

// «Não cai» explícito (v0.29): um aparelho antigo (versao 1) não pode apagá-lo em silêncio.
{
  const v2 = (o) => { o._sync.versao = 2; return o; };
  const base = v2(snap(perfilBase()));
  acha(P(base).topicos, "t2").naoCai = true;
  // Aparelho antigo sobe o tópico SEM a marca (montado antes de ela existir) e mexe em outra coisa.
  const antigo = clone(base); antigo._sync.versao = 1; delete acha(P(antigo).topicos, "t2").naoCai; acha(P(antigo).topicos, "t2").status = "estudando"; antigo._sync.atualizadoEm = em(10);
  const r = mesclarCom(base, clone(base), antigo);
  const t2 = acha(P(r.estado).topicos, "t2");
  ok(t2.naoCai === true, "naoCai) aparelho antigo não apaga a marca «Não cai»");
  ok(t2.status === "estudando", "naoCai) a outra edição do aparelho antigo entra");
  ok(r.conflitos.some((c) => c.tipo === "nao-cai-preservado"), "naoCai) o caso aparece no relatório da mesclagem");
  const hist = (r.estado.conflitosSync || []).filter((c) => c.tipo === "nao-cai-preservado");
  ok(hist.length === 1 && hist[0].automatico && hist[0].caminho.endsWith("t2.naoCai") && hist[0].id && hist[0].em, "naoCai) o caso fica no HISTÓRICO gravado (estado.conflitosSync)");
  // Uma segunda mesclagem igual não duplica o registro (mesmo id).
  const r1b = mesclarCom(r.estado, r.estado, antigo);
  ok((r1b.estado.conflitosSync || []).filter((c) => c.tipo === "nao-cai-preservado").length === 1, "naoCai) mesclar de novo não duplica o histórico");
  // O aparelho antigo deu um NÍVEL ao tópico: decisão posterior, vale o nível.
  const nivel = clone(antigo); acha(P(nivel).topicos, "t2").peso = 70; acha(P(nivel).topicos, "t2").maisCai = true;
  const r2 = mesclarCom(base, clone(base), nivel);
  const t2b = acha(P(r2.estado).topicos, "t2");
  ok(t2b.peso === 70 && !t2b.naoCai, "naoCai) nível dado no aparelho antigo vence a marca antiga");
  // Aparelho NOVO (versao 2) que tirou a marca: é decisão do usuário, vale.
  const novo = clone(base); delete acha(P(novo).topicos, "t2").naoCai; novo._sync.atualizadoEm = em(10);
  const r3 = mesclarCom(base, clone(base), novo);
  ok(!acha(P(r3.estado).topicos, "t2").naoCai, "naoCai) aparelho novo que voltou o tópico a «sem classificação» é respeitado");
}

// aulaConcluida) Frente 73, E5: a aula concluída é campo da aula (concluida, concluidaEm).
{
  const comAulas = () => { const p = perfilBase(); p.aulas = [{ id: "a1", nome: "Aula 01", topicoIds: ["t1"] }, { id: "a2", nome: "Aula 02", topicoIds: ["t2"] }]; return p; };
  const base = snap(comAulas());
  // Dois aparelhos concluem aulas DIFERENTES: as duas ficam concluídas, sem conflito.
  const pc = clone(base); Object.assign(acha(P(pc).aulas, "a1"), { concluida: true, concluidaEm: em(5) }); pc._sync.atualizadoEm = em(5);
  const cel = clone(base); Object.assign(acha(P(cel).aulas, "a2"), { concluida: true, concluidaEm: em(8) }); acha(P(cel).topicos, "t2").concluido = true; cel._sync.atualizadoEm = em(8);
  const r = mesclarCom(base, pc, cel);
  ok(acha(P(r.estado).aulas, "a1").concluida === true && acha(P(r.estado).aulas, "a2").concluida === true, "aulaConcluida) aulas diferentes concluídas em dois aparelhos: as duas ficam");
  ok(acha(P(r.estado).topicos, "t2").concluido === true, "aulaConcluida) o tópico concluído junto com a aula no outro aparelho entra");
  ok(r.conflitos.length === 0, "aulaConcluida) aulas diferentes não são conflito");
  // Os dois concluem a MESMA aula (horários diferentes): fica concluída; a data é a do lado mais recente.
  const pc2 = clone(base); Object.assign(acha(P(pc2).aulas, "a1"), { concluida: true, concluidaEm: em(5) }); pc2._sync.atualizadoEm = em(5);
  const cel2 = clone(base); Object.assign(acha(P(cel2).aulas, "a1"), { concluida: true, concluidaEm: em(9) }); cel2._sync.atualizadoEm = em(9);
  const r2 = mesclarCom(base, pc2, cel2);
  const a1 = acha(P(r2.estado).aulas, "a1");
  ok(a1.concluida === true && a1.concluidaEm === em(9), "aulaConcluida) a mesma aula concluída nos dois: fica concluída, com a data mais recente");
  ok(r2.conflitos.every((c) => c.automatico) && !(r2.perguntas || []).length, "aulaConcluida) a mesma aula nos dois não vira pergunta ao usuário (só a data, resolvida sozinha)");
  // Um aparelho reabre a aula e o outro só mexe em outra coisa: vale a reabertura.
  const baseC = snap((() => { const p = comAulas(); Object.assign(p.aulas[0], { concluida: true, concluidaEm: em(1) }); return p; })());
  const reab = clone(baseC); Object.assign(acha(P(reab).aulas, "a1"), { concluida: false, concluidaEm: null }); reab._sync.atualizadoEm = em(6);
  const outro = clone(baseC); P(outro).questoes.push({ id: "q-x", enunciado: "nova" }); outro._sync.atualizadoEm = em(7);
  const r3 = mesclarCom(baseC, reab, outro);
  ok(acha(P(r3.estado).aulas, "a1").concluida === false && tem(P(r3.estado).questoes, "q-x"), "aulaConcluida) reabrir a aula num aparelho vale, e a edição do outro entra");
}

// Frente 74 (decisões de 23/12/2026): número de questões e duração da prova moram em `concurso`, ao lado da
// regra de aprovação. Um aparelho preenche um, o outro preenche o outro: os dois ficam.
{
  const comConc = () => { const p = perfilBase(); p.concurso = { id: "c1", cargo: "Analista", banca: "X", regra: { minGeral: 60 } }; return p; };
  const base = snap(comConc());
  const pc = clone(base); P(pc).concurso.numQuestoes = 100; pc._sync.atualizadoEm = em(5);
  const cel = clone(base); P(cel).concurso.duracaoMin = 270; P(cel).concurso.regra = { minGeral: 60, minGrupo: 30 }; cel._sync.atualizadoEm = em(8);
  const r = mesclarCom(base, pc, cel);
  const c = P(r.estado).concurso;
  ok(c.numQuestoes === 100 && c.duracaoMin === 270, "F74 concurso) número de questões num aparelho e duração no outro: os dois ficam");
  ok(c.regra && c.regra.minGrupo === 30 && c.regra.minGeral === 60, "F74 concurso) a regra de aprovação editada no outro aparelho entra junto");
  ok(r.conflitos.length === 0, "F74 concurso) campos diferentes do concurso não são conflito");
  // Os dois mudam o número de questões: vence o mais recente, sem pergunta.
  const a = clone(base); P(a).concurso.numQuestoes = 80; a._sync.atualizadoEm = em(5);
  const b = clone(base); P(b).concurso.numQuestoes = 120; b._sync.atualizadoEm = em(9);
  const r2 = mesclarCom(base, a, b);
  ok(P(r2.estado).concurso.numQuestoes === 120 && !(r2.perguntas || []).length, "F74 concurso) o mesmo campo nos dois: vale o mais recente, sem pergunta");
  // Aparelho com versão antiga (sem os campos) não apaga o que o novo preencheu.
  const novo = clone(base); P(novo).concurso.numQuestoes = 60; P(novo).concurso.duracaoMin = 240; novo._sync.atualizadoEm = em(5);
  const velho = clone(base); P(velho).concurso.banca = "Y"; velho._sync.atualizadoEm = em(9);
  const r3 = mesclarCom(base, novo, velho);
  ok(P(r3.estado).concurso.numQuestoes === 60 && P(r3.estado).concurso.duracaoMin === 240 && P(r3.estado).concurso.banca === "Y", "F74 concurso) aparelho sem os campos novos não os apaga");
}

if (erros.length) {
  console.error("FALHOU:\n- " + erros.join("\n- "));
  process.exit(1);
}
console.log("OK: mesclagem em 3 vias (criação, edição por campo, exclusão com marca, conflitos, órfãos, base velha, 3 aparelhos)");

// Teste do foco compartilhado Hoje ↔ Planejamento (src/foco.js) — redesign Ciclo 13, PR 6.
// Uso: node dev/teste-foco.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const F = await import(pathToFileURL(resolve(aqui, "..", "src/foco.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const FASES = { E: { nome: "Estudo" }, A: { nome: "Prática" }, R: { nome: "Revisão" } };

// store falso mínimo: tarefas do dia, avulsas, tópicos, ciclo e perfil
function storeFalso() {
  const st = { topicos: [{ id: "t1", nome: "Tutela provisória" }, { id: "t2", nome: "Recursos" }] };
  const dados = { dia: [], avulsas: [], perfil: "p1", cicloTopico: st.topicos[1], cicloFase: "R" };
  return {
    dados,
    get: () => st,
    perfilAtivoId: () => dados.perfil,
    tarefasDoDia: () => dados.dia,
    tarefasAvulsasHoje: () => dados.avulsas,
    planoHoje: () => ({ fase: dados.cicloFase, faseInfo: FASES[dados.cicloFase], topico: dados.cicloTopico }),
  };
}
// O dia do teste é HOJE (como no app): resumoFoco usa todayISO(), e um dia fixo dispararia a
// «virada do dia» e limparia a escolha manual em qualquer outra data (falhou assim no CI de 01/12).
const { todayISO } = await import(pathToFileURL(resolve(aqui, "..", "src/util.js")).href);
const DIA = todayISO();
const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const AMANHA = somaDias(DIA, 1), DEPOIS = somaDias(DIA, 2);

// 1) dia sem tarefa → sugestão do ciclo
{ const s = storeFalso();
  const r = F.resolverFoco(s, s.planoHoje(), DIA);
  ok(r.tarefaFoco === null && F.sel.topicoId === "t2" && F.sel.fase === "R", "sem tarefa: tópico e fase do ciclo");
  const f = F.resumoFoco(s, FASES);
  ok(f && f.origem === "ciclo" && f.titulo === "Recursos", "Planejamento: «Sugestão do ciclo: Revisão em Recursos»"); }

// 2) com tarefa no dia → a primeira pendente vira foco (Hoje e Planejamento iguais)
{ const s = storeFalso();
  s.dados.dia = [{ id: "m1", tipo: "missao", titulo: "Materiais — Tutela", topicoId: "t1", categoria: "Materiais", estimMin: 50, concluida: false },
                 { id: "m2", tipo: "missao", titulo: "Prática — Recursos", topicoId: "t2", categoria: "Prática", concluida: false }];
  F.sel.dia = null; // força recálculo como num app recém-aberto
  const r = F.resolverFoco(s, s.planoHoje(), DIA);
  ok(r.tarefaFoco && r.tarefaFoco.id === "m1" && F.sel.blocoMin === 50 && F.sel.fase === "E", "semente do plano: 1ª tarefa, bloco e fase pela categoria");
  const f = F.resumoFoco(s, FASES);
  ok(f.origem === "plano" && f.titulo === "Materiais — Tutela", "Planejamento mostra a MESMA tarefa do Hoje");

  // 3) concluir a tarefa em foco → cai para a próxima pendente
  s.dados.dia[0].concluida = true;
  const r2 = F.resolverFoco(s, s.planoHoje(), DIA);
  ok(r2.tarefaFoco && r2.tarefaFoco.id === "m2" && F.sel.fase === "A", "concluída sai do foco; a próxima entra");

  // 4) escolha manual sobrevive a navegação (novas chamadas de resolverFoco)
  Object.assign(F.sel, { tarefaId: null, tarefaTipo: null, missaoId: null, blocoMin: null, manual: true, topicoId: "t1", fase: "E" });
  F.resolverFoco(s, s.planoHoje(), DIA); F.resolverFoco(s, s.planoHoje(), DIA);
  ok(F.sel.manual && F.sel.topicoId === "t1", "escolha manual não é atropelada pela semente ao navegar");
  const f2 = F.resumoFoco(s, FASES);
  ok(f2.origem === "escolha" && f2.titulo === "Tutela provisória", "Planejamento mostra a escolha manual");

  // 5) troca de perfil → zera
  s.dados.perfil = "p2";
  F.resolverFoco(s, s.planoHoje(), DIA);
  ok(!F.sel.manual && F.sel.perfil === "p2", "troca de perfil zera a escolha");

  // 6) virada do dia → zera
  Object.assign(F.sel, { manual: true, topicoId: "t1" });
  F.resolverFoco(s, s.planoHoje(), AMANHA);
  ok(!F.sel.manual && F.sel.dia === AMANHA, "virada do dia zera a escolha"); }

// 6b) concluir a ÚLTIMA tarefa sem escolha manual → cai no ciclo (não fica o tópico da tarefa)
{ const s = storeFalso();
  s.dados.dia = [{ id: "u1", tipo: "missao", titulo: "Única", topicoId: "t1", categoria: "Prática", concluida: false }];
  F.sel.dia = null; F.resolverFoco(s, s.planoHoje(), DIA);
  ok(F.sel.topicoId === "t1", "pré: tarefa única em foco");
  s.dados.dia[0].concluida = true; F.resolverFoco(s, s.planoHoje(), DIA);
  ok(F.sel.topicoId === "t2" && F.sel.fase === "R", "concluída a última: tópico e fase do CICLO (sem resto da tarefa)");
  ok(F.resumoFoco(s, FASES).origem === "ciclo", "Planejamento: sugestão do ciclo, igual ao Hoje"); }

// 7) o objeto é único (as telas leem o mesmo estado)
{ const ref = F.sel; const s = storeFalso(); F.resolverFoco(s, s.planoHoje(), DEPOIS);
  ok(ref === F.sel, "sel nunca é substituído (só zerado no lugar)"); }

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: foco compartilhado (ciclo, plano, conclusão, escolha manual, perfil, virada do dia)");

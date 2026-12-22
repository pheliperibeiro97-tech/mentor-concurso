// Frente 73, E10 (M4): subitens do tópico (src/subitens.js) e a mesclagem de dois aparelhos (R2-13).
// Uso: node dev/teste-subitens-73.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", f)).href);
const S = await imp("src/subitens.js");
const { mesclar } = await imp("src/mesclagem.js");

const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const NOME = "(2) Pessoas naturais · Direitos da personalidade · Ausência · Domicílio; Bens · Lei Geral de Proteção de Dados";
const T = { id: "top_a", nome: NOME };

// Corte local em « · » e «; »; nome de um assunto só não tem subitens.
{
  const p = S.partesDoNome(NOME);
  ok(p.join("|") === "Pessoas naturais|Direitos da personalidade|Ausência|Domicílio|Bens|Lei Geral de Proteção de Dados", `corte: ${p.join("|")}`);
  ok(S.partesDoNome("Contratos em espécie").length === 0, "um assunto só não vira subitem");
  ok(S.partesDoNome("A · A").length === 0, "partes repetidas não contam duas vezes");
  ok(S.partesDoNome("Lei 8.112/90: regime jurídico · Processo administrativo disciplinar").length === 2, "ponto dentro do número não corta");
  ok(S.nomeNaLinha(T) === "(2) Pessoas naturais", "a linha mostra a 1ª parte");
  ok(S.nomeNaLinha({ nome: "Contratos" }) === "Contratos", "sem partes, o nome inteiro");
}

// Ids determinísticos: o mesmo tópico e o mesmo nome dão o mesmo id em qualquer aparelho.
{
  const a = S.subitensDe(T), b = S.subitensDe({ ...T });
  ok(a.length === 6 && a.every((x, i) => x.id === b[i].id), "mesmos ids nas duas leituras");
  ok(new Set(a.map((x) => x.id)).size === 6, "ids distintos entre os subitens");
  ok(S.idSubitem("top_a", "Ausência") === S.idSubitem("top_a", "  ausencia "), "o id ignora acento, caixa e espaço");
  ok(S.idSubitem("top_a", "Ausência") !== S.idSubitem("top_b", "Ausência"), "o id depende do tópico");
  const pr = S.progressoSubitens(T);
  ok(pr && pr.feitos === 0 && pr.total === 6, `progresso 0/6: ${JSON.stringify(pr)}`);
  ok(S.progressoSubitens({ id: "x", nome: "Contratos" }) === null, "sem subitens, sem progresso");
}

// Marcar grava a lista inteira; renomear o tópico depois não mexe nela.
{
  const sub = S.subitensDe(T)[2];
  const l = S.marcarNaLista(T, sub.id, true, "2026-12-22T10:00:00Z");
  ok(l.length === 6 && l[2].feito && l[2].feitoEm && l.filter((x) => x.feito).length === 1, "marca só o subitem pedido");
  const renomeado = { ...T, nome: "Pessoas naturais (novo nome)", subitens: l };
  ok(S.subitensDe(renomeado).length === 6 && S.progressoSubitens(renomeado).feitos === 1, "renomear não mexe na lista gravada");
  const des = S.marcarNaLista({ ...T, subitens: l }, sub.id, false, "x");
  ok(!des[2].feito && !des[2].feitoEm, "desmarcar tira o feito e a data");
  ok(l.filter((x) => "feito" in x).length === 1, "só o feito é gravado (campo ausente vale não)");
}

// Mesclagem: dois aparelhos marcam subitens diferentes do mesmo tópico, sem base comum de subitens.
{
  const lista = S.subitensDe(T);
  const base = { modificadoEm: "2026-12-22T09:00:00Z", topicos: [{ ...T }] };
  const local = { modificadoEm: "2026-12-22T10:00:00Z", topicos: [{ ...T, subitens: S.marcarNaLista(T, lista[0].id, true, "2026-12-22T10:00:00Z") }] };
  const remoto = { modificadoEm: "2026-12-22T11:00:00Z", topicos: [{ ...T, subitens: S.marcarNaLista(T, lista[3].id, true, "2026-12-22T11:00:00Z") }] };
  const m = mesclar({ base, local, remoto, agora: "2026-12-22T12:00:00Z" });
  const st = m.estado || m;
  const subs = st.topicos[0].subitens || [];
  ok(subs.length === 6, `nenhum subitem duplicado: ${subs.length}`);
  ok(new Set(subs.map((x) => x.id)).size === 6, "ids únicos depois da mesclagem");
  ok(subs.filter((x) => x.feito).map((x) => x.nome).join("|") === "Pessoas naturais|Domicílio", `os dois feitos ficam: ${subs.filter((x) => x.feito).map((x) => x.nome).join("|")}`);
  // Sem base (a primeira sincronização depois de atualizar): os dois feitos também ficam.
  const sb = ((mesclar({ base: null, local, remoto, agora: "2026-12-22T12:00:00Z" }).estado).topicos[0].subitens || []);
  ok(sb.length === 6 && sb.filter((x) => x.feito).length === 2, `sem base: ${sb.length} subitens, ${sb.filter((x) => x.feito).length} feitos`);
  // Os dois aparelhos marcam o MESMO subitem: um só, feito.
  const l2 = { modificadoEm: "2026-12-22T10:00:00Z", topicos: [{ ...T, subitens: S.marcarNaLista(T, lista[1].id, true, "2026-12-22T10:00:00Z") }] };
  const r2 = { modificadoEm: "2026-12-22T11:00:00Z", topicos: [{ ...T, subitens: S.marcarNaLista(T, lista[1].id, true, "2026-12-22T10:05:00Z") }] };
  const m2 = mesclar({ base, local: l2, remoto: r2, agora: "2026-12-22T12:00:00Z" });
  const s2 = ((m2.estado || m2).topicos[0].subitens || []);
  ok(s2.length === 6 && s2.filter((x) => x.feito).length === 1, `mesmo subitem nos dois: ${s2.length} e ${s2.filter((x) => x.feito).length} feito`);
}

// Desmarcar num aparelho, o outro sem mexer: a mesclagem leva o desmarcado.
{
  const lista = S.subitensDe(T);
  const marcada = S.marcarNaLista(T, lista[0].id, true, "2026-12-22T10:00:00Z");
  const base = { modificadoEm: "2026-12-22T09:00:00Z", topicos: [{ ...T, subitens: marcada }] };
  const local = { modificadoEm: "2026-12-22T10:00:00Z", topicos: [{ ...T, subitens: S.marcarNaLista({ ...T, subitens: marcada }, lista[0].id, false, "x") }] };
  const remoto = { modificadoEm: "2026-12-22T11:00:00Z", topicos: [{ ...T, subitens: marcada }] };
  const m = mesclar({ base, local, remoto, agora: "2026-12-22T12:00:00Z" });
  ok(!((m.estado || m).topicos[0].subitens || []).some((x) => x.feito), "o desmarcado vence o lado que não mexeu");
}

// Unificar dois tópicos: soma sem repetir, feito em qualquer um vale feito, id refeito para o destino.
{
  const dest = { id: "top_d", nome: "Pessoas naturais · Ausência" };
  const orig = { id: "top_o", nome: "Ausência · Domicílio" };
  const origMarcado = { ...orig, subitens: S.marcarNaLista(orig, S.subitensDe(orig)[0].id, true, "2026-12-22T10:00:00Z") };
  const u = S.unirSubitens(dest, origMarcado);
  ok(u.map((x) => x.nome).join("|") === "Pessoas naturais|Ausência|Domicílio", `união sem repetir: ${u.map((x) => x.nome).join("|")}`);
  ok(u.find((x) => x.nome === "Ausência").feito, "feito no tópico de origem vale feito");
  ok(u.every((x) => x.id === S.idSubitem("top_d", x.nome)), "ids do destino");
  ok(S.unirSubitens({ id: "d", nome: "Contratos" }, { id: "o", nome: "Doação" }) === null, "nenhum dos dois com subitens: nada a gravar");
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: subitens (corte local, ids determinísticos, marcar, renomear, mesclagem de dois aparelhos, unificar)");

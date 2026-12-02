// Edição divergente em dois aparelhos NÃO pode perder dado (achado A1 da auditoria de
// 28/11/2026). Puro, em memória: nunca toca no cofre.
//
// Foi FALHA ESPERADA até a Onda 1 da reconstrução: `decidir()` aplicava "o mais recente
// vence" sobre o estado INTEIRO, e o que o aparelho mais antigo criou sumia sem pergunta.
// Agora o ciclo é `cicloSync` (mesclagem em 3 vias contra a base, src/mesclagem.js) e o
// teste virou proteção: se o defeito voltar, ele falha.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const src = readFileSync("src/sync.js", "utf8").replace('import { store } from "./store.js";', "const store = { get: () => ({}) };");
// `sync.js` importa `config-local.js`: o módulo viaja junto para o diretório temporário.
const dir = mkdtempSync(join(tmpdir(), "sync-div-"));
writeFileSync(join(dir, "config-local.js"), readFileSync("src/config-local.js", "utf8"));
writeFileSync(join(dir, "mesclagem.js"), readFileSync("src/mesclagem.js", "utf8")); // importado por sync.js
writeFileSync(join(dir, "restauracao.js"), readFileSync("src/restauracao.js", "utf8")); // importado por sync.js (v0.24h)
writeFileSync(join(dir, "sync.mjs"), src);
const S = await import(pathToFileURL(join(dir, "sync.mjs")).href);

let falhas = 0;
const ok = (c, n) => { console.log((c ? "  ok   " : "  FALHA") + " " + n); if (!c) falhas++; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const base = {
  modificadoEm: "2026-11-28T09:00:00.000Z",
  config: {},
  documentos: [],
  questoes: Array.from({ length: 20 }, (_, i) => ({ id: "q" + i, enunciado: "questão " + i })),
  sessoes: Array.from({ length: 10 }, (_, i) => ({ id: "s" + i, tempoSeg: 1800 })),
  flashcards: [],
};

// Os dois aparelhos partiram do mesmo estado, já sincronizado: essa é a BASE de cada um.
const baseSnap = S.montarSnapshotSync(base, "base");

// Um ciclo de sync do ponto de vista de UM aparelho, pelo mesmo `cicloSync` que o app usa.
// Devolve o estado local resultante e o que ele deixaria na nuvem.
function sincronizar(local, remotoSnap, nome) {
  const localSnap = S.montarSnapshotSync(local, nome);
  const c = S.cicloSync({ base: baseSnap, localSnap, remoto: remotoSnap, agora: "2026-11-28T11:00:00.000Z", dispositivo: nome });
  if (c.guarda) return { pergunta: true, estado: local, nuvem: remotoSnap };
  return { estado: c.mudaLocal ? S.aplicarRemoto(local, c.mesclado) : local, nuvem: c.mudaRemoto ? c.mesclado : remotoSnap };
}
const tem = (lista, id) => (lista || []).some((x) => x.id === id);

// 1) PC offline cria uma questão às 10:00; o iPad registra uma sessão às 10:05 e sobe
//    primeiro; o PC volta à rede. Nada pode sumir do PC, nem em silêncio.
{
  const pc = clone(base), ipad = clone(base);
  pc.questoes.push({ id: "q-pc", enunciado: "criada offline no PC" });
  pc.modificadoEm = "2026-11-28T10:00:00.000Z";
  ipad.sessoes.push({ id: "s-ipad", tempoSeg: 2700 });
  ipad.modificadoEm = "2026-11-28T10:05:00.000Z";
  const r = sincronizar(pc, S.montarSnapshotSync(ipad, "ipad"), "pc");
  ok(!r.pergunta, "1) divergência comum não precisa de pergunta");
  ok(tem(r.estado.questoes, "q-pc"), "1) a questão criada offline no PC continua no PC");
  ok(tem(r.estado.sessoes, "s-ipad"), "1) a sessão do iPad chega ao PC");
  ok(tem(r.nuvem.questoes, "q-pc") && tem(r.nuvem.sessoes, "s-ipad"), "1) a nuvem termina com as duas coisas");
}

// 2) Ordem inversa: o PC edita por ÚLTIMO (10:10) e sobe. A sessão do iPad não pode sumir
//    da nuvem.
{
  const pc = clone(base), ipad = clone(base);
  ipad.sessoes.push({ id: "s-ipad-2", tempoSeg: 2700 });
  ipad.modificadoEm = "2026-11-28T10:05:00.000Z";
  pc.questoes.push({ id: "q-pc-2", enunciado: "x" });
  pc.modificadoEm = "2026-11-28T10:10:00.000Z";
  const r = sincronizar(pc, S.montarSnapshotSync(ipad, "ipad"), "pc");
  ok(tem(r.nuvem.sessoes, "s-ipad-2"), "2) a sessão do iPad continua na nuvem depois de o PC subir");
  ok(tem(r.nuvem.questoes, "q-pc-2"), "2) a questão do PC chega à nuvem");
  ok(tem(r.estado.sessoes, "s-ipad-2"), "2) e o PC recebe a sessão do iPad");
}

// 3) Cofre ainda vazio: o ciclo tem de MANDAR o estado para a nuvem (e não só dizer que mandou).
{
  const c = S.cicloSync({ base: null, localSnap: S.montarSnapshotSync(clone(base), "pc"), remoto: null, dispositivo: "pc" });
  ok(c.acao === "subir" && c.mudaRemoto === true && c.mudaLocal === false, "3) cofre vazio: a nuvem recebe tudo e o aparelho não muda");
  ok(c.mesclado._sync.formato === S.FORMATO_SYNC, "3) o que sobe declara o formato novo");
}

if (falhas) { console.error(`\n${falhas} perda(s) de dado na edição divergente.`); process.exit(1); }
console.log("\nEdição divergente: nada se perdeu.");

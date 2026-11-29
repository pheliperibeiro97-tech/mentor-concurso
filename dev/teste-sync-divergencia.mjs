// Edição divergente em dois aparelhos NÃO pode perder dado (achado A1 da auditoria de
// 28/11/2026). Puro, em memória: nunca toca no cofre.
//
// FALHA ESPERADA até a Onda 1 da reconstrução: hoje `decidir()` aplica "o mais recente
// vence" sobre o estado INTEIRO, então o que o aparelho mais antigo criou some sem
// pergunta. O teste afirma o comportamento CERTO; `rodar-testes.mjs` o trata como falha
// esperada enquanto ele estiver na lista FALHA_ESPERADA. Quando a mesclagem por item
// entrar e ele passar, o executor acusa — e o nome sai da lista para virar proteção.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const src = readFileSync("src/sync.js", "utf8").replace('import { store } from "./store.js";', "const store = { get: () => ({}) };");
// `sync.js` importa `config-local.js`: o módulo viaja junto para o diretório temporário.
const dir = mkdtempSync(join(tmpdir(), "sync-div-"));
writeFileSync(join(dir, "config-local.js"), readFileSync("src/config-local.js", "utf8"));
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

// Um ciclo de sync do ponto de vista de UM aparelho, com a guarda anti-perda que o app usa.
// Devolve o estado local resultante e o que ele deixaria na nuvem.
function sincronizar(local, remotoSnap, nome) {
  const localSnap = S.montarSnapshotSync(local, nome);
  const acao = S.decidir(localSnap, remotoSnap);
  const pl = S.peso(localSnap), pr = S.peso(remotoSnap);
  const guarda =
    (acao === "baixar" && (S.encolheria(pl, pr) || S.encolheriaTexto(S.pesoTexto(localSnap), S.pesoTexto(remotoSnap)))) ||
    (acao === "subir" && (S.encolheria(pr, pl) || S.encolheriaTexto(S.pesoTexto(remotoSnap), S.pesoTexto(localSnap))));
  if (guarda) return { pergunta: true, estado: local, nuvem: remotoSnap };
  if (acao === "baixar") return { estado: S.aplicarRemoto(local, remotoSnap), nuvem: remotoSnap };
  if (acao === "subir") return { estado: local, nuvem: localSnap };
  return { estado: local, nuvem: remotoSnap };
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
  ok(r.pergunta || tem(r.estado.questoes, "q-pc"), "1) a questão criada offline no PC continua no PC (ou o app pergunta)");
  ok(r.pergunta || tem(r.estado.sessoes, "s-ipad"), "1) a sessão do iPad chega ao PC");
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
  ok(r.pergunta || tem(r.nuvem.sessoes, "s-ipad-2"), "2) a sessão do iPad continua na nuvem depois de o PC subir");
  ok(r.pergunta || tem(r.nuvem.questoes, "q-pc-2"), "2) a questão do PC chega à nuvem");
}

if (falhas) { console.error(`\n${falhas} perda(s) de dado na edição divergente.`); process.exit(1); }
console.log("\nEdição divergente: nada se perdeu.");

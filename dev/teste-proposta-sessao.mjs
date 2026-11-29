// Teste da proposta de sessão de um toque (src/proposta-sessao.js), Onda 3. Dados sintéticos.
// Uso: node dev/teste-proposta-sessao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const { montarPropostaSessao } = await import(pathToFileURL(resolve(aqui, "..", "src/proposta-sessao.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const agora = Date.parse("2026-11-29T14:51:00Z");
const inicio = Date.parse("2026-11-29T14:03:00Z");
const iso = (min) => new Date(inicio + min * 60000).toISOString();
const snap = { modo: "livre", elapsed: 47 * 60 + 12, fase: "E", topicoId: "t-tutela", perfilId: "p1", iniciadoEm: inicio, pausadoSeg: 0 };
const tentativas = [
  { data: iso(10), acertou: true, topicoId: "t-tutela" },
  { data: iso(12), acertou: false, topicoId: "t-tutela" },
  { data: iso(20), acertou: true, topicoId: "t-sentenca" },
  { data: new Date(inicio - 3600000).toISOString(), acertou: true, topicoId: "t-x" }, // antes da sessão
];
const atividades = [
  { tipo: "leitura", titulo: "Aula 15", pagina: 12, em: inicio + 60000 },
  { tipo: "leitura", titulo: "Aula 15", pagina: 31, em: inicio + 30 * 60000 },
  { tipo: "leitura", titulo: "Aula 15", pagina: 18, em: inicio + 15 * 60000 },
  { tipo: "leitura", titulo: "Outra", pagina: 5, em: inicio - 3600000 }, // antes da sessão
];

let p = montarPropostaSessao({ snap, agora, tentativas, atividades, perfilAtivoId: "p1" });
ok(p.tempoSeg === 47 * 60 + 12, "o tempo é o do cronômetro");
ok(p.topicoId === "t-tutela" && p.origemTopico === "cronometro", "o tópico vem do cronômetro quando ele tem");
ok(p.qAcertos === 2 && p.qErros === 1, `conta só as questões feitas DURANTE a sessão (${p.qAcertos}/${p.qErros})`);
ok(p.leituras.length === 1 && p.leituras[0].de === 12 && p.leituras[0].ate === 31 && p.paginas === 20, "leitura: págs. 12 a 31 (20), sem a leitura de antes");

// Sem tópico no cronômetro: o da maioria das questões; sem questões: o foco do dia.
p = montarPropostaSessao({ snap: { ...snap, topicoId: null }, agora, tentativas, atividades: [], foco: { topicoId: "t-foco", fase: "R" } });
ok(p.topicoId === "t-tutela" && p.origemTopico === "questoes", "sem tópico no cronômetro, vale o tópico da maioria das questões");
p = montarPropostaSessao({ snap: { ...snap, topicoId: null, fase: null }, agora, tentativas: [], atividades: [], foco: { topicoId: "t-foco", fase: "R" } });
ok(p.topicoId === "t-foco" && p.origemTopico === "foco" && p.fase === "R", "sem nada, vale o foco do dia (tópico e fase)");

// Tópico que não existe mais / tempo de outro concurso: não entra.
p = montarPropostaSessao({ snap, agora, tentativas: [], atividades: [], existeTopico: (id) => id !== "t-tutela" });
ok(p.topicoId === null, "tópico do cronômetro que não existe mais não é proposto");
p = montarPropostaSessao({ snap: { ...snap, perfilId: "p2" }, agora, tentativas: [], atividades: [], perfilAtivoId: "p1" });
ok(p.outroConcurso && p.topicoId === null, "tempo cronometrado em outro concurso: avisa e não usa o tópico de lá");

// Pomodoro: o tempo é o acumulado de estudo, não a fase atual.
p = montarPropostaSessao({ snap: { ...snap, modo: "pomodoro", elapsed: 120, pomoEstudoSeg: 3000 }, agora });
ok(p.tempoSeg === 3000, "no Pomodoro, o tempo é o acumulado de estudo");

// Cronômetro de versão antiga (sem iniciadoEm): estima o início pelo tempo + pausas.
p = montarPropostaSessao({ snap: { ...snap, iniciadoEm: 0, pausadoSeg: 0 }, agora, tentativas });
ok(Math.abs(p.inicio - (agora - (47 * 60 + 12) * 1000)) < 1000, "sem iniciadoEm, o início é estimado");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: proposta de sessão de um toque (tempo, tópico e sua origem, questões e páginas da sessão)");

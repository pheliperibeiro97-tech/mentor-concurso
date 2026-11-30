// Teste da transcrição das aulas (src/transcricao.js) e do corte de MP3/WAV na importação
// (src/gravacao.js). Uso: node dev/teste-transcricao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const T = await import(pathToFileURL(resolve(aqui, "..", "src/transcricao.js")).href);
const G = await import(pathToFileURL(resolve(aqui, "..", "src/gravacao.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const perto = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;

// ---- Tempo
ok(T.lerTempo("01:15") === 75 && T.lerTempo("1:02:05") === 3725 && T.lerTempo(42) === 42 && T.lerTempo("12") === 12 && T.lerTempo("abc") === null, "lê MM:SS, H:MM:SS e segundos");
ok(T.fmtTempo(75) === "1:15" && T.fmtTempo(3725) === "1:02:05" && T.fmtTempo(0) === "0:00", "formata o tempo");
ok(JSON.stringify(T.iniciosDosBlocos({ blocos: 3, durBlocos: [60, 59.5, 30] })) === "[0,60,119.5]", "início dos blocos pelas durações");
ok(JSON.stringify(T.iniciosDosBlocos({ blocos: 3 })) === "[0,60,120]", "gravação sem durações: 60 s por bloco");

// ---- Resposta da IA → segmentos (tempo absoluto, ordem, limites, duvidoso)
const segs = T.normalizarSegmentos({ segmentos: [
  { inicio: "00:02", texto: "  O princípio da legalidade   estrita ", duvidoso: false },
  { inicio: "00:30", texto: "vale para a administração [inaudível]" },
  { inicio: "00:10", texto: "fora de ordem" },
  { inicio: "05:00", texto: "tempo além do fim" },
  { inicio: "00:40", texto: "" },
  { texto: "sem tempo", duvidoso: true },
] }, { offset: 120, duracao: 60 });
ok(segs.length === 5, "descarta só o vazio: " + segs.length);
ok(segs[0].t === 122 && segs[0].texto === "O princípio da legalidade estrita", "tempo absoluto (offset do bloco) e espaços normalizados");
ok(segs[1].duvidoso === true, "[inaudível] marca duvidoso");
ok(segs[2].t === 150, "tempo fora de ordem cola no anterior");
ok(segs[3].t === 180, "tempo além do fim do bloco fica preso no fim");
ok(segs[4].duvidoso === true && segs[4].t === 180, "sem tempo cola no anterior e mantém o duvidoso da IA");
ok(T.normalizarSegmentos({}, {}).length === 0 && T.normalizarSegmentos(null).length === 0, "resposta vazia ou estranha: nenhum segmento");

// ---- Trechos para a busca e situação
const dados = { v: 1, blocos: { 1: [{ t: 60, texto: "Segundo bloco, primeira frase da aula." }, { t: 100, texto: "Segundo bloco, segunda frase." }], 0: [{ t: 0, texto: "Primeiro bloco: abertura da aula de hoje.", duvidoso: true }, { t: 30, texto: "Ainda no primeiro bloco." }] } };
const tr = T.trechosParaBusca(dados, 90);
ok(tr.length === 2 && tr[0].t === 0 && tr[1].t === 100 && /abertura/.test(tr[0].texto) && /primeira frase/.test(tr[0].texto), "trechos de ~90 s em ordem de tempo: " + JSON.stringify(tr.map((x) => x.t)));
const sit = T.situacao({ blocos: 3 }, dados);
ok(sit.feitos === 2 && sit.total === 3 && !sit.completa && sit.duvidosos === 1, "situação: 2 de 3, 1 duvidoso");
ok(T.situacao({ blocos: 2 }, dados).completa, "completa quando todos os blocos têm transcrição");
ok(perto(T.custoEstimadoUSD(3600), 0.0886, 0.001), "custo estimado de 1 h: " + T.custoEstimadoUSD(3600));

// ---- Cache + armazenamento (blob falso)
const mem = new Map();
T.usarArmazenamento({ getBlob: async (k) => mem.get(k), setBlob: async (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v))); }, delBlob: async (k) => { mem.delete(k); } });
const v0 = T.versaoTranscricoes();
await T.salvarBlocoTranscrito("g1", 0, [{ t: 0, texto: "texto da IA", duvidoso: true }]);
ok(mem.has("trans:g1") && T.versaoTranscricoes() > v0, "salvar grava no blob e muda a versão (o índice de busca se refaz)");
await T.editarSegmento("g1", 0, 0, "texto corrigido à mão");
const ed = T.transcricaoEmMemoria("g1").blocos[0][0];
ok(ed.texto === "texto corrigido à mão" && ed.editado && !ed.duvidoso && mem.get("trans:g1").blocos[0][0].editado, "edição à mão marca editado, tira o duvidoso e grava");
await T.apagarTranscricao("g1");
ok(!mem.has("trans:g1") && !T.transcricaoEmMemoria("g1"), "apagar tira do blob e da memória");
mem.set("trans:g2", { v: 1, blocos: { 0: [{ t: 0, texto: "do blob" }] } });
ok((await T.carregarTranscricao("g2")).blocos[0][0].texto === "do blob" && T.transcricaoEmMemoria("g2"), "carregar traz do blob para a memória");

// ---- MP3: corte na fronteira dos quadros, duração exata, ID3 e lixo tolerados
const QUADRO = 417; // MPEG-1 Layer III, 128 kbps, 44,1 kHz, sem padding
const nQuadros = 1000;
const id3 = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 20, ...new Array(20).fill(0)]);
const lixo = new Uint8Array([1, 2, 3, 0xff, 0x00, 7]);
const mp3 = new Uint8Array(id3.length + nQuadros * QUADRO + lixo.length);
mp3.set(id3, 0);
let p = id3.length;
for (let i = 0; i < nQuadros; i++) {
  if (i === 500) { mp3.set(lixo, p); p += lixo.length; }
  mp3.set([0xff, 0xfb, 0x90, 0x00], p);
  p += QUADRO;
}
const partes = G.partesMp3(mp3, { alvoSeg: 10 });
const durQ = 1152 / 44100;
ok(partes && partes.length === 3, "MP3 de ~26 s em partes de 10 s: " + (partes && partes.length));
ok(partes && perto(partes.reduce((a, x) => a + x.seg, 0), nQuadros * durQ, 0.001), "a soma das partes dá a duração exata");
ok(partes && partes[0].ini === id3.length && partes.every((x, i) => i === 0 || x.ini === partes[i - 1].fim) && partes[2].fim === mp3.length, "partes contíguas, sem a tag ID3 e até o fim");
ok(partes && partes.slice(1).every((x) => mp3[x.ini] === 0xff && mp3[x.ini + 1] === 0xfb), "cada parte começa num quadro");
ok(G.partesMp3(new Uint8Array(5000)) === null, "bytes que não são MP3: não corta");
const grandes = G.partesMp3(mp3, { alvoSeg: 999, maxBytes: 100 * QUADRO });
ok(grandes && grandes.every((x) => x.fim - x.ini <= 100 * QUADRO + lixo.length), "respeita o limite de bytes por parte");

// ---- WAV: corte alinhado, cabeçalho em cada parte
const sr = 8000, segWav = 25, n = sr * segWav;
const wav = new Uint8Array(44 + n * 2);
const dv = new DataView(wav.buffer);
wav.set([82, 73, 70, 70], 0); dv.setUint32(4, 36 + n * 2, true); wav.set([87, 65, 86, 69], 8);
wav.set([102, 109, 116, 32], 12); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
wav.set([100, 97, 116, 97], 36); dv.setUint32(40, n * 2, true);
const pw = G.partesWav(wav, { alvoSeg: 10 });
ok(pw && pw.length === 3 && perto(pw[0].seg, 10) && perto(pw[2].seg, 5), "WAV de 25 s em 10 + 10 + 5: " + (pw && pw.map((x) => x.seg)));
const reparse = pw && G.partesWav(pw[2].bytes, { alvoSeg: 999 });
ok(reparse && reparse.length === 1 && perto(reparse[0].seg, 5), "cada parte é um WAV válido sozinho");
ok(G.partesWav(new Uint8Array(100)) === null, "bytes que não são WAV: não corta");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: transcrição (tempos, segmentos, trechos, custo, cache) e corte de MP3/WAV na importação");

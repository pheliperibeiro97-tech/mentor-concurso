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

// ---- Lotes (cota gratuita: até 5 trechos seguidos, até 5 min por pedido)
const lotes = T.planejarLotes([0, 1, 2, 3, 4, 5, 6, 9, 10], [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60]);
ok(JSON.stringify(lotes) === "[[0,1,2,3,4],[5,6],[9,10]]", "lotes de até 5 trechos SEGUIDOS: " + JSON.stringify(lotes));
ok(JSON.stringify(T.planejarLotes([0, 1, 2], [300, 300, 120])) === "[[0],[1],[2]]", "partes de 5 min vão sozinhas");
ok(JSON.stringify(T.planejarLotes([0, 1, 2], [120, 120, 120])) === "[[0,1],[2]]", "não passa de 5 min por pedido");
ok(JSON.stringify(T.planejarLotes([3, 1, 2], [])) === "[[1,2,3]]", "sem durações: 60 s cada, em ordem");
const partesLote = [{ n: 4, offset: 240, dur: 60 }, { n: 5, offset: 300, dur: 60 }, { n: 6, offset: 360, dur: 30 }];
const dist = T.distribuirSegmentos({ segmentos: [
  { parte: 1, inicio: "00:10", texto: "primeira parte, tempo da parte" },
  { parte: 2, inicio: "00:05", texto: "segunda parte, tempo da parte" },
  { parte: 2, inicio: "01:10", texto: "segunda parte, tempo contado do começo do lote" },
  { inicio: "02:05", texto: "sem parte: o tempo do lote decide (terceira)" },
] }, partesLote);
ok(dist.get(4).length === 1 && dist.get(4)[0].t === 250, "parte 1: tempo absoluto = offset + tempo da parte");
ok(dist.get(5).length === 2 && dist.get(5)[0].t === 305 && dist.get(5)[1].t === 310, "parte 2: aceita tempo da parte E tempo do lote: " + JSON.stringify(dist.get(5).map((x) => x.t)));
ok(dist.get(6).length === 1 && dist.get(6)[0].t === 365, "sem «parte»: vai para o trecho certo pelo tempo do lote");
const vazio = T.distribuirSegmentos({ segmentos: [] }, partesLote);
ok([4, 5, 6].every((n) => Array.isArray(vazio.get(n)) && vazio.get(n).length === 0), "silêncio: todo trecho do lote aparece (vazio), para contar como feito");
ok(T.distribuirSegmentos({ segmentos: [{ inicio: "00:03", texto: "um só" }] }, [{ n: 0, offset: 0, dur: 60 }]).get(0)[0].t === 3, "lote de um trecho sem «parte»");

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

// ---- Sincronização: a versão do estado manda; pedidos simultâneos fazem UMA busca
const velha = { v: 1, blocos: { 0: [{ t: 0, texto: "versão velha" }] } };
const nova = { v: 1, blocos: { 0: [{ t: 0, texto: "versão corrigida em outro aparelho" }] } };
mem.set("trans:g3", JSON.parse(JSON.stringify(velha)));
let chamadas = 0;
T.usarRemoto(async (id) => { chamadas++; await new Promise((ok) => setTimeout(ok, 30)); return id === "g3" ? JSON.parse(JSON.stringify(nova)) : null; });
const [r1, r2] = await Promise.all([T.carregarTranscricao("g3", T.assinatura(nova)), T.carregarTranscricao("g3", T.assinatura(nova))]);
ok(chamadas === 1 && r1.blocos[0][0].texto === nova.blocos[0][0].texto && r2 === r1, `pedidos simultâneos: uma busca só, os dois com a versão nova (${chamadas} busca)`);
ok(mem.get("trans:g3").blocos[0][0].texto === nova.blocos[0][0].texto, "a versão do cofre fica guardada neste aparelho");
ok((await T.carregarTranscricao("g3", T.assinatura(nova))) && chamadas === 1, "com a cópia certa, não busca de novo");
ok((await T.carregarTranscricao("g3")).blocos[0][0].texto === nova.blocos[0][0].texto && chamadas === 1, "sem assinatura esperada: só a cópia daqui");
ok((await T.carregarTranscricao("g4", "outra")) === null && chamadas === 2, "sem cópia e sem objeto no cofre: nada (e não insiste antes de 1 minuto)");
ok((await T.carregarTranscricao("g4", "outra")) === null && chamadas === 2, "intervalo de 1 minuto entre buscas da mesma versão");
T.usarRemoto(null);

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

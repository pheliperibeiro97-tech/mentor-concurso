// Teste do corte de M4A (AAC em MP4) e de AAC solto em partes ADTS (src/m4a.js), com MP4s
// montados aqui: o comum (tabela de amostras, como o gravador do celular) e o fragmentado (como
// o navegador grava). Os quadros AAC são bytes de mentira: o que se testa é o contêiner, o
// cabeçalho ADTS e o tempo. A decodificação de verdade é conferida no navegador
// (RECONSTRUCAO/ferramentas/e2e-m4a.mjs). Uso: node dev/teste-m4a.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/m4a.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const perto = (a, b, tol = 0.001) => Math.abs(a - b) <= tol;

// ---- Montador de MP4 (só para o teste) ----
const be32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const be16 = (v) => [(v >>> 8) & 255, v & 255];
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const caixa = (tipo, ...corpo) => { const b = corpo.flat(Infinity); return [...be32(8 + b.length), ...ascii(tipo), ...b]; };
const plena = (tipo, versao, flags, ...corpo) => caixa(tipo, versao, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255, ...corpo);
const desc = (tag, corpo) => [tag, 0x80, 0x80, 0x80, corpo.length, ...corpo]; // tamanho em 4 bytes, como os muxers costumam
function esdsDe(asc) {
  const dsi = desc(0x05, asc);
  const dcd = desc(0x04, [0x40, 0x15, 0, 0, 0, ...be32(128000), ...be32(128000), ...dsi]);
  const es = desc(0x03, [...be16(1), 0x00, ...dcd, ...desc(0x06, [0x02])]);
  return plena("esds", 0, 0, es);
}
function trakDe({ asc, escala, trackId = 1, stbl }) {
  const mp4a = caixa("mp4a", 0, 0, 0, 0, 0, 0, ...be16(1), 0, 0, 0, 0, 0, 0, 0, 0, ...be16(1), ...be16(16), 0, 0, 0, 0, ...be32(escala << 16), esdsDe(asc));
  return caixa("trak",
    plena("tkhd", 0, 3, ...be32(0), ...be32(0), ...be32(trackId), ...be32(0), ...be32(0), new Array(60).fill(0)),
    caixa("mdia",
      plena("mdhd", 0, 0, ...be32(0), ...be32(0), ...be32(escala), ...be32(0), 0x55, 0xc4, 0, 0),
      plena("hdlr", 0, 0, ...be32(0), ...ascii("soun"), new Array(12).fill(0), ...ascii("som"), 0),
      caixa("minf", caixa("stbl", plena("stsd", 0, 0, ...be32(1), mp4a), ...stbl))));
}
// MP4 comum: mdat ANTES do moov (como o gravador do Android), quadros em chunks de tamanho variável.
function mp4Comum(asc, quadros, escala, porChunk = [3, 3, 2]) {
  const ftyp = caixa("ftyp", ...ascii("M4A "), ...be32(0), ...ascii("M4A isom"));
  const dados = quadros.flatMap((q) => [...q]);
  const mdatIni = ftyp.length + 8;
  // chunks: porChunk[i] amostras no chunk i (o último padrão se repete)
  const chunks = [];
  let i = 0, c = 0, off = mdatIni;
  while (i < quadros.length) {
    const n = Math.min(porChunk[Math.min(c, porChunk.length - 1)], quadros.length - i);
    chunks.push({ off, n });
    for (let k = 0; k < n; k++) off += quadros[i + k].length;
    i += n; c++;
  }
  // stsc em runs: primeiro chunk de cada valor novo
  const runs = [];
  chunks.forEach((ch, idx) => { if (!runs.length || runs[runs.length - 1].n !== ch.n) runs.push({ primeiro: idx + 1, n: ch.n }); });
  const stbl = [
    plena("stts", 0, 0, ...be32(2), ...be32(quadros.length - 1), ...be32(1024), ...be32(1), ...be32(512)), // último quadro mais curto
    plena("stsc", 0, 0, ...be32(runs.length), runs.map((r) => [...be32(r.primeiro), ...be32(r.n), ...be32(1)])),
    plena("stsz", 0, 0, ...be32(0), ...be32(quadros.length), quadros.map((q) => be32(q.length))),
    plena("stco", 0, 0, ...be32(chunks.length), chunks.map((ch) => be32(ch.off))),
  ];
  const mdat = caixa("mdat", dados);
  const moov = caixa("moov", plena("mvhd", 0, 0, new Array(96).fill(0)), trakDe({ asc, escala, stbl }));
  return new Uint8Array([...ftyp, ...mdat, ...moov]);
}
// MP4 fragmentado: moov com mvex/trex, depois pares moof+mdat (data-offset relativo ao moof).
function mp4Fragmentado(asc, quadros, escala, porFrag = 4) {
  const ftyp = caixa("ftyp", ...ascii("iso6"), ...be32(0), ...ascii("iso6mp41"));
  const stblVazio = [plena("stts", 0, 0, ...be32(0)), plena("stsc", 0, 0, ...be32(0)), plena("stsz", 0, 0, ...be32(0), ...be32(0)), plena("stco", 0, 0, ...be32(0))];
  const moov = caixa("moov", plena("mvhd", 0, 0, new Array(96).fill(0)), trakDe({ asc, escala, stbl: stblVazio }),
    caixa("mvex", plena("trex", 0, 0, ...be32(1), ...be32(1), ...be32(1024), ...be32(0), ...be32(0))));
  const out = [...ftyp, ...moov];
  for (let i = 0; i < quadros.length; i += porFrag) {
    const grupo = quadros.slice(i, i + porFrag);
    const montarMoof = (dataOff) => caixa("moof", plena("mfhd", 0, 0, ...be32(i / porFrag + 1)),
      caixa("traf", plena("tfhd", 0, 0x020000, ...be32(1)), plena("tfdt", 0, 0, ...be32(i * 1024)),
        plena("trun", 0, 0x000201, ...be32(grupo.length), ...be32(dataOff), grupo.map((q) => be32(q.length))))); // data-offset + tamanhos; duração do trex
    const tamMoof = montarMoof(0).length;
    out.push(...montarMoof(tamMoof + 8), ...caixa("mdat", grupo.flatMap((q) => [...q])));
  }
  return new Uint8Array(out);
}

// AAC-LC, 44,1 kHz, mono: aot 2, sfi 4, canais 1.
const ASC_LC = [0x12, 0x08];
ok(JSON.stringify(M.lerAsc(new Uint8Array(ASC_LC))) === JSON.stringify({ perfil: 1, sfi: 4, canais: 1, taxa: 44100 }), "lê o AudioSpecificConfig do AAC-LC");
// HE-AAC explícito: aot 5, núcleo 24 kHz, estéreo, extensão 48 kHz, núcleo LC.
const bitsHe = "00101" + "0110" + "0010" + "0011" + "00010";
const ASC_HE = bitsHe.padEnd(Math.ceil(bitsHe.length / 8) * 8, "0").match(/.{8}/g).map((b) => parseInt(b, 2));
ok(JSON.stringify(M.lerAsc(new Uint8Array(ASC_HE))) === JSON.stringify({ perfil: 1, sfi: 6, canais: 2, taxa: 24000 }), "HE-AAC vira o núcleo AAC-LC na taxa do núcleo");
ok(M.lerAsc(new Uint8Array([0xf8])) === null, "ASC curto ou estranho: nada");

let semente = 7;
const aleatorio = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
const quadros = Array.from({ length: 50 }, (_, i) => Uint8Array.from({ length: 120 + Math.floor(aleatorio() * 300) }, (_, k) => (i * 31 + k) & 255));
const durTotal = (49 * 1024 + 512) / 44100;

for (const [nome, mp4] of [["comum", mp4Comum(ASC_LC, quadros, 44100)], ["fragmentado", mp4Fragmentado(ASC_LC, quadros, 44100)]]) {
  const info = M.amostrasAac(mp4);
  ok(info && info.amostras.length === 50, `${nome}: acha as 50 amostras (${info && info.amostras.length})`);
  ok(info && info.amostras.every((a, i) => a.tam === quadros[i].length && mp4[a.off] === quadros[i][0] && mp4[a.off + a.tam - 1] === quadros[i][quadros[i].length - 1]), `${nome}: posição e tamanho de cada amostra`);
  const durEsperada = nome === "comum" ? durTotal : (50 * 1024) / 44100;
  ok(info && perto(info.amostras.reduce((s, a) => s + a.dur, 0), durEsperada), `${nome}: duração pela tabela de tempos`);
  const partes = M.partesM4a(mp4, { alvoSeg: 0.4 });
  ok(partes && partes.length === Math.ceil(durEsperada / 0.4) - (nome === "comum" ? 0 : 0) || (partes && partes.length >= 3), `${nome}: corta em partes (${partes && partes.length})`);
  ok(partes && perto(partes.reduce((s, p) => s + p.seg, 0), durEsperada), `${nome}: a soma das partes dá a duração`);
  // relê as partes como AAC solto: mesmos quadros, cabeçalho certo
  const relidos = [];
  for (const p of partes || []) {
    const u = p.bytes;
    let o = 0;
    while (o < u.length) {
      const len = ((u[o + 3] & 3) << 11) | (u[o + 4] << 3) | (u[o + 5] >> 5);
      ok(u[o] === 0xff && u[o + 1] === 0xf1 && ((u[o + 2] >> 6) & 3) === 1 && ((u[o + 2] >> 2) & 15) === 4 && (((u[o + 2] & 1) << 2) | (u[o + 3] >> 6)) === 1, `${nome}: cabeçalho ADTS (LC, 44,1 kHz, mono) no byte ${o}`);
      relidos.push(u.subarray(o + 7, o + len));
      o += len;
    }
  }
  ok(relidos.length === 50 && relidos.every((r, i) => r.length === quadros[i].length && r.every((b, k) => b === quadros[i][k])), `${nome}: os quadros saem intactos, em ordem`);
}

// AAC solto (ADTS): corta sem mexer nos quadros; ID3 na frente é pulado.
const adts = M.partesM4a(mp4Comum(ASC_LC, quadros, 44100), { alvoSeg: 999 })[0].bytes;
const comId3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5, ...adts]);
const pa = M.partesAdts(comId3, { alvoSeg: 0.4 });
ok(pa && pa.length >= 3 && perto(pa.reduce((s, p) => s + p.seg, 0), (50 * 1024) / 44100), "AAC solto: partes pela contagem de quadros");
ok(pa && pa.reduce((s, p) => s + p.bytes.length, 0) === adts.length, "AAC solto: nenhum byte de áudio perdido ou duplicado");
ok(M.partesM4a(new Uint8Array(5000)) === null && M.partesAdts(new Uint8Array(5000)) === null, "bytes que não são MP4/AAC: não corta");
// Não-AAC (OTI diferente de 0x40): devolve null e o arquivo fica inteiro.
const alac = mp4Comum(ASC_LC, quadros, 44100);
const pos = alac.findIndex((b, i) => b === 0x04 && alac[i + 1] === 0x80 && alac[i + 5] === 0x40);
alac[pos + 5] = 0x6b; // MP3 em MP4
ok(M.partesM4a(alac) === null, "trilha que não é AAC: não corta (fica inteiro)");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: M4A (MP4 comum e fragmentado) e AAC solto em partes ADTS, sem decodificar");

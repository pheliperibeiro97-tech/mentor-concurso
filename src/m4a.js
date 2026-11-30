// M4A (MP4 com AAC) e AAC solto (ADTS) → PARTES de até 5 minutos, sem decodificar o som
// (Onda 8, 29/11/2026).
//
// Por quê: o Gemini aceita no máximo ~20 MB por envio, e 1 hora de M4A de gravador de celular
// passa de 50 MB. Decodificar para cortar estouraria a memória em aula longa. Os quadros AAC já
// estão prontos dentro do MP4: basta tirá-los da tabela de amostras (MP4 comum, `stbl`) ou dos
// fragmentos (`moof`/`trun`, o que o navegador grava), pôr o cabeçalho ADTS de 7 bytes em cada
// um e cortar nas fronteiras dos quadros. AAC em ADTS ("audio/aac") toca no navegador e o
// Gemini aceita. A duração de cada parte sai EXATA da tabela de tempos do próprio arquivo.
//
// Não serve (devolve null e o arquivo fica inteiro): áudio que não é AAC (ALAC "sem perdas" do
// gravador do iPhone, Opus em MP4), AAC com configuração de canais por PCE, arquivo cifrado.
// Módulo puro: testado em dev/teste-m4a.mjs.

const u32 = (u8, o) => ((u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3]) >>> 0;
const u64 = (u8, o) => u32(u8, o) * 4294967296 + u32(u8, o + 4);
const tipo4 = (u8, o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
export const TAXAS_AAC = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

// Caixas (boxes) entre `ini` e `fim`: [{ tipo, ini, dados, fim }].
export function caixas(u8, ini = 0, fim = u8.length) {
  const out = [];
  let o = ini;
  while (o + 8 <= fim) {
    let tam = u32(u8, o);
    const tipo = tipo4(u8, o + 4);
    let cab = 8;
    if (tam === 1) { if (o + 16 > fim) break; tam = u64(u8, o + 8); cab = 16; }
    else if (tam === 0) tam = fim - o;
    if (tam < cab) break;
    out.push({ tipo, ini: o, dados: o + cab, fim: Math.min(o + tam, fim) });
    o += tam;
  }
  return out;
}
const filho = (u8, cx, tipo) => (cx ? caixas(u8, cx.dados, cx.fim).find((c) => c.tipo === tipo) || null : null);
const filhos = (u8, cx, tipo) => (cx ? caixas(u8, cx.dados, cx.fim).filter((c) => c.tipo === tipo) : []);
const caminho = (u8, cx, ...tipos) => tipos.reduce((c, t) => filho(u8, c, t), cx);

// Descritor MPEG-4 (esds): tag + tamanho em até 4 bytes de 7 bits.
function descritor(u8, o) {
  const tag = u8[o];
  let tam = 0, i = o + 1;
  for (let k = 0; k < 4; k++) { const b = u8[i++]; tam = (tam << 7) | (b & 0x7f); if (!(b & 0x80)) break; }
  return { tag, dados: i, fim: i + tam };
}
function ascDoEsds(u8, esds) {
  let d = descritor(u8, esds.dados + 4); // pula versão+flags
  if (d.tag !== 0x03) return null;
  let o = d.dados + 2;
  const fl = u8[o++];
  if (fl & 0x80) o += 2;
  if (fl & 0x40) o += 1 + u8[o];
  if (fl & 0x20) o += 2;
  d = descritor(u8, o);
  if (d.tag !== 0x04) return null;
  if (![0x40, 0x66, 0x67, 0x68].includes(u8[d.dados])) return null; // não é AAC
  d = descritor(u8, d.dados + 13);
  if (d.tag !== 0x05 || d.fim <= d.dados) return null;
  return u8.subarray(d.dados, d.fim);
}
// AudioSpecificConfig → o que o cabeçalho ADTS precisa. HE-AAC (SBR/PS) vira o núcleo AAC-LC
// na taxa do núcleo: o decodificador acha o SBR sozinho (sinalização implícita).
export function lerAsc(asc) {
  let bit = 0;
  const ler = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      if ((bit >> 3) >= asc.length) throw new Error("ASC curto");
      v = (v << 1) | ((asc[bit >> 3] >> (7 - (bit & 7))) & 1);
      bit++;
    }
    return v;
  };
  try {
    let aot = ler(5); if (aot === 31) aot = 32 + ler(6);
    let sfi = ler(4);
    if (sfi === 15) sfi = TAXAS_AAC.indexOf(ler(24));
    const canais = ler(4);
    if (aot === 5 || aot === 29) { const ext = ler(4); if (ext === 15) ler(24); aot = ler(5); if (aot === 31) aot = 32 + ler(6); }
    if (aot < 1 || aot > 4 || sfi < 0 || canais < 1 || canais > 7) return null;
    return { perfil: aot - 1, sfi, canais, taxa: TAXAS_AAC[sfi] };
  } catch (_) { return null; }
}
export function cabecalhoAdts(cfg, tamQuadro) {
  const len = tamQuadro + 7;
  return [0xff, 0xf1, (cfg.perfil << 6) | (cfg.sfi << 2) | (cfg.canais >> 2), ((cfg.canais & 3) << 6) | (len >> 11), (len >> 3) & 0xff, ((len & 7) << 5) | 0x1f, 0xfc];
}

// Amostras AAC da trilha de áudio: { cfg, amostras: [{ off, tam, dur }] } (dur em segundos).
export function amostrasAac(u8) {
  const topo = caixas(u8);
  const moov = topo.find((c) => c.tipo === "moov");
  if (!moov) return null;
  const trak = filhos(u8, moov, "trak").find((t) => { const h = caminho(u8, t, "mdia", "hdlr"); return h && tipo4(u8, h.dados + 8) === "soun"; });
  if (!trak) return null;
  const tkhd = filho(u8, trak, "tkhd");
  const mdhd = caminho(u8, trak, "mdia", "mdhd");
  const stbl = caminho(u8, trak, "mdia", "minf", "stbl");
  const stsd = filho(u8, stbl, "stsd");
  if (!tkhd || !mdhd || !stbl || !stsd) return null;
  const trackId = u32(u8, tkhd.dados + (u8[tkhd.dados] === 1 ? 20 : 12));
  const escala = u32(u8, mdhd.dados + (u8[mdhd.dados] === 1 ? 20 : 12)) || 1;
  const mp4a = caixas(u8, stsd.dados + 8, stsd.fim).find((c) => c.tipo === "mp4a");
  if (!mp4a) return null;
  const vSom = (u8[mp4a.dados + 8] << 8) | u8[mp4a.dados + 9];
  const dentro = caixas(u8, mp4a.dados + 28 + (vSom === 1 ? 16 : vSom === 2 ? 36 : 0), mp4a.fim);
  const esds = dentro.find((c) => c.tipo === "esds") || filho(u8, dentro.find((c) => c.tipo === "wave"), "esds");
  const cfg = esds && lerAsc(ascDoEsds(u8, esds) || new Uint8Array(0));
  if (!cfg) return null;
  const amostras = [];
  const cabe = (off, tam) => off >= 0 && tam > 0 && off + tam <= u8.length;

  // MP4 comum: tabela de amostras (stsz, stsc, stco/co64, stts).
  const stsz = filho(u8, stbl, "stsz"), stsc = filho(u8, stbl, "stsc"), stts = filho(u8, stbl, "stts");
  const stco = filho(u8, stbl, "stco"), co64 = filho(u8, stbl, "co64");
  const nAmostras = stsz ? u32(u8, stsz.dados + 8) : 0;
  if (nAmostras && stsc && stts && (stco || co64)) {
    const tamFixo = u32(u8, stsz.dados + 4);
    const tamDe = (i) => tamFixo || u32(u8, stsz.dados + 12 + 4 * i);
    const tabCo = stco || co64;
    const nChunks = u32(u8, tabCo.dados + 4);
    const offChunk = (i) => (stco ? u32(u8, stco.dados + 8 + 4 * i) : u64(u8, co64.dados + 8 + 8 * i));
    const nRuns = u32(u8, stsc.dados + 4);
    const runs = Array.from({ length: nRuns }, (_, r) => ({ primeiro: u32(u8, stsc.dados + 8 + 12 * r), porChunk: u32(u8, stsc.dados + 12 + 12 * r) }));
    const nTts = u32(u8, stts.dados + 4);
    let tt = 0, ttResta = nTts ? u32(u8, stts.dados + 8) : 0, delta = nTts ? u32(u8, stts.dados + 12) : 1024;
    let i = 0, r = 0;
    for (let c = 0; c < nChunks && i < nAmostras; c++) {
      while (r + 1 < runs.length && c + 1 >= runs[r + 1].primeiro) r++;
      let off = offChunk(c);
      for (let k = 0; k < (runs[r] ? runs[r].porChunk : 0) && i < nAmostras; k++, i++) {
        while (ttResta === 0 && tt + 1 < nTts) { tt++; ttResta = u32(u8, stts.dados + 8 + 8 * tt); delta = u32(u8, stts.dados + 12 + 8 * tt); }
        ttResta--;
        const tam = tamDe(i);
        if (!cabe(off, tam)) return null;
        amostras.push({ off, tam, dur: delta / escala });
        off += tam;
      }
    }
  }

  // MP4 fragmentado (o que o navegador grava): moof/traf/trun, com os padrões do trex.
  if (!amostras.length) {
    const trex = filhos(u8, filho(u8, moov, "mvex"), "trex").find((t) => u32(u8, t.dados + 4) === trackId);
    const padDur = trex ? u32(u8, trex.dados + 12) : 1024, padTam = trex ? u32(u8, trex.dados + 16) : 0;
    for (const moof of topo.filter((c) => c.tipo === "moof")) {
      for (const traf of filhos(u8, moof, "traf")) {
        const tfhd = filho(u8, traf, "tfhd");
        if (!tfhd || u32(u8, tfhd.dados + 4) !== trackId) continue;
        const fl = u32(u8, tfhd.dados) & 0xffffff;
        let p = tfhd.dados + 8, base = moof.ini, dur = padDur, tamP = padTam;
        if (fl & 0x1) { base = u64(u8, p); p += 8; }
        if (fl & 0x2) p += 4;
        if (fl & 0x8) { dur = u32(u8, p); p += 4; }
        if (fl & 0x10) { tamP = u32(u8, p); p += 4; }
        let prox = base;
        for (const trun of filhos(u8, traf, "trun")) {
          const tf = u32(u8, trun.dados) & 0xffffff;
          const n = u32(u8, trun.dados + 4);
          let q = trun.dados + 8, off = prox;
          if (tf & 0x1) { off = base + (u32(u8, q) | 0); q += 4; }
          if (tf & 0x4) q += 4;
          for (let k = 0; k < n; k++) {
            const d = tf & 0x100 ? u32(u8, (q += 4) - 4) : dur;
            const t = tf & 0x200 ? u32(u8, (q += 4) - 4) : tamP;
            if (tf & 0x400) q += 4;
            if (tf & 0x800) q += 4;
            if (!cabe(off, t)) return null;
            amostras.push({ off, tam: t, dur: d / escala });
            off += t;
          }
          prox = off;
        }
      }
    }
  }
  return amostras.length ? { cfg, amostras } : null;
}

// Agrupa quadros em partes de até `alvoSeg` segundos e `maxBytes` bytes e escreve cada parte
// em ADTS. `quadros`: [{ off, tam, dur }]; `cab(q)` devolve o cabeçalho ADTS do quadro (ou null
// se ele já vem com cabeçalho, caso do AAC solto).
function emPartes(u8, quadros, cab, { alvoSeg, maxBytes }) {
  const partes = [];
  let atual = [], seg = 0, bytes = 0;
  const fechar = () => {
    if (!atual.length) return;
    const out = new Uint8Array(bytes);
    let o = 0;
    for (const q of atual) {
      const h = cab(q);
      if (h) { out.set(h, o); o += h.length; }
      out.set(u8.subarray(q.off, q.off + q.tam), o);
      o += q.tam;
    }
    partes.push({ bytes: out, seg });
    atual = []; seg = 0; bytes = 0;
  };
  for (const q of quadros) {
    const extra = cab(q) ? 7 : 0;
    if (atual.length && (seg >= alvoSeg || bytes + q.tam + extra > maxBytes)) fechar();
    atual.push(q); seg += q.dur; bytes += q.tam + extra;
  }
  fechar();
  return partes;
}

// M4A → [{ bytes (ADTS), seg }] ou null.
export function partesM4a(u8, { alvoSeg = 300, maxBytes = 12 * 1024 * 1024 } = {}) {
  const info = amostrasAac(u8);
  if (!info || info.amostras.some((a) => a.tam + 7 > 8191)) return null; // frame_length tem 13 bits
  return emPartes(u8, info.amostras, (q) => cabecalhoAdts(info.cfg, q.tam), { alvoSeg, maxBytes });
}

// AAC solto (ADTS) → [{ bytes, seg }] ou null. Os quadros já têm cabeçalho: só corta.
export function partesAdts(u8, { alvoSeg = 300, maxBytes = 12 * 1024 * 1024 } = {}) {
  let p = 0;
  if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) p = 10 + (((u8[6] & 0x7f) << 21) | ((u8[7] & 0x7f) << 14) | ((u8[8] & 0x7f) << 7) | (u8[9] & 0x7f));
  const quadros = [];
  while (p + 7 <= u8.length) {
    if (u8[p] !== 0xff || (u8[p + 1] & 0xf6) !== 0xf0) { p++; continue; }
    const sfi = (u8[p + 2] >> 2) & 0xf;
    const len = ((u8[p + 3] & 3) << 11) | (u8[p + 4] << 3) | (u8[p + 5] >> 5);
    const blocos = (u8[p + 6] & 3) + 1;
    if (sfi > 12 || len < 7 || p + len > u8.length) { p++; continue; }
    quadros.push({ off: p, tam: len, dur: (blocos * 1024) / TAXAS_AAC[sfi] });
    p += len;
  }
  if (quadros.length < 10) return null;
  return emPartes(u8, quadros, () => null, { alvoSeg, maxBytes });
}

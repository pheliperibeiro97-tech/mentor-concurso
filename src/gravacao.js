// GRAVAÇÃO DE AULAS (Onda 8, 29/11/2026).
//
// Blocos INDEPENDENTES de 1 minuto: o gravador é fechado e reaberto a cada minuto, e cada bloco
// é guardado assim que fica pronto (blob `aud:<gravação>:<n>`). Por quê:
//   - uma interrupção (chamada, tela bloqueada, navegador suspenso) perde no máximo o último
//     minuto, e o app avisa que a gravação parou;
//   - cada bloco toca e pode ser transcrito sozinho (um arquivo único só teria cabeçalho no 1º).
// O áudio fica NESTE aparelho: fora do estado e fora do sync (o estado guarda só os metadados).
// Importar MP3, WAV ou M4A guarda o arquivo como um bloco só.

import { setBlob, getBlob, delBlob } from "./persistence.js";
import { partesM4a, partesAdts } from "./m4a.js";

export const SEG_BLOCO = 60;
export const LIMITE_PADRAO_MB = 2000;
export const KBPS = 32;
const chave = (id, n) => `aud:${id}:${n}`;

export function mimePreferido() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) {}
  }
  return "";
}

const paraDataURL = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(r.error); r.readAsDataURL(blob); });
// Sem fetch(data:…): a CSP da web conta fetch de data: como conexão (connect-src) e o bloquearia.
function deDataURL(url) {
  const [cab, b64] = String(url).split(",");
  const mime = (cab.match(/^data:([^;]+)/) || [])[1] || "audio/webm";
  const bin = atob(b64 || "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function guardarBloco(id, n, blob) {
  return setBlob(chave(id, n), { audio: await paraDataURL(blob), mime: blob.type || "audio/webm", bytes: blob.size });
}
export async function lerBloco(id, n) {
  const v = await getBlob(chave(id, n));
  return v && v.audio ? deDataURL(v.audio) : null;
}
export async function apagarBlocos(id, total) {
  for (let n = 0; n < total; n++) { try { await delBlob(chave(id, n)); } catch (_) {} }
}

// Grava com rotação de blocos. `aoBloco(n, blob, seg)` é chamado a cada bloco pronto (o chamador
// guarda e atualiza os metadados); `aoParar({ interrompida, motivo })` quando acaba.
export async function iniciarGravacao({ aoBloco, aoParar, segBloco = SEG_BLOCO }) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error("Este navegador não permite gravar áudio."), { code: "SEM_SUPORTE" });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = mimePreferido();
  let n = 0, rec = null, parando = false, timer = null, inicioBloco = 0, encerrado = false, motivoInterrupcao = null;
  const fim = (interrompida, motivo) => {
    if (encerrado) return;
    encerrado = true;
    clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    aoParar && aoParar({ interrompida, motivo });
  };
  const abrir = () => {
    // 32 kbps: voz de aula fica clara em Opus e 1 hora ocupa ~14 MB (o padrão do navegador, ~128 kbps, ~55 MB).
    rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: KBPS * 1000 });
    const partes = [];
    inicioBloco = Date.now();
    rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
    rec.onstop = async () => {
      const seg = Math.round((Date.now() - inicioBloco) / 1000);
      if (partes.length) {
        const blob = new Blob(partes, { type: rec.mimeType || mime || "audio/webm" });
        try { await aoBloco(n, blob, seg); } catch (_) {}
        n++;
      }
      if (parando) fim(!!motivoInterrupcao, motivoInterrupcao);
      else abrir(); // próximo bloco
    };
    rec.onerror = () => { motivoInterrupcao = "erro do gravador"; parando = true; try { rec.stop(); } catch (_) { fim(true, motivoInterrupcao); } };
    rec.start();
    timer = setTimeout(() => { try { rec.state === "recording" && rec.stop(); } catch (_) {} }, segBloco * 1000);
  };
  // Microfone cortado pelo sistema (outro app, tela bloqueada no celular): para e avisa.
  stream.getAudioTracks().forEach((t) => {
    t.onended = () => {
      motivoInterrupcao = "o microfone foi desligado";
      parando = true;
      try { if (rec && rec.state === "recording") rec.stop(); else fim(true, motivoInterrupcao); } catch (_) { fim(true, motivoInterrupcao); }
    };
  });
  abrir();
  return {
    parar() { parando = true; clearTimeout(timer); try { rec && rec.state === "recording" ? rec.stop() : fim(false, null); } catch (_) { fim(false, null); } },
    get blocos() { return n; },
    mime,
  };
}

// ---- Aparelho -------------------------------------------------------------------------------
// O áudio (e a transcrição) ficam no aparelho que gravou; os METADADOS sincronizam. Cada
// gravação leva o id do aparelho para a tela dizer "o áudio está em outro aparelho" em vez de
// oferecer Ouvir/Transcrever que falhariam.
export function idAparelho() {
  try {
    let id = localStorage.getItem("mentor-aparelho-id");
    if (!id) { id = "ap_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem("mentor-aparelho-id", id); }
    return id;
  } catch (_) { return "ap_desconhecido"; }
}

// ---- Importação em partes -------------------------------------------------------------------
// Arquivo importado longo vira BLOCOS (como a gravação): tocar, transcrever e retomar funcionam
// igual, e nenhuma chamada à IA passa do limite de envio. Sem decodificar o som:
//   - MP3: corta na fronteira dos quadros; a duração sai exata da contagem de amostras;
//   - WAV: corta os dados no alinhamento das amostras e põe um cabeçalho em cada parte.
//   - M4A (AAC em MP4) e AAC solto: os quadros AAC viram partes em ADTS (src/m4a.js).
// Outros formatos (OGG, M4A "sem perdas"…) ficam inteiros: não dá para cortar sem decodificar.
export const PARTE_SEG = 300; // 5 minutos
export const PARTE_MAX_BYTES = 12 * 1024 * 1024;

const BR_M1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BR_M2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
// Quadro MP3 (Layer III) em `p`: { tam, amostras, sr } ou null.
function quadroMp3(u8, p) {
  if (p + 4 > u8.length || u8[p] !== 0xff || (u8[p + 1] & 0xe0) !== 0xe0) return null;
  const ver = (u8[p + 1] >> 3) & 3, layer = (u8[p + 1] >> 1) & 3;
  if (ver === 1 || layer !== 1) return null; // só Layer III
  const bri = u8[p + 2] >> 4, sri = (u8[p + 2] >> 2) & 3, pad = (u8[p + 2] >> 1) & 1;
  if (bri === 0 || bri === 15 || sri === 3) return null;
  const sr = SR[ver][sri];
  const br = (ver === 3 ? BR_M1 : BR_M2)[bri] * 1000;
  const tam = Math.floor(((ver === 3 ? 144 : 72) * br) / sr) + pad;
  return tam > 4 ? { tam, amostras: ver === 3 ? 1152 : 576, sr } : null;
}
// Bytes do MP3 → [{ ini, fim, seg }] ou null se não reconhecer.
export function partesMp3(u8, { alvoSeg = PARTE_SEG, maxBytes = PARTE_MAX_BYTES } = {}) {
  let p = 0;
  if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) { // ID3v2
    const tam = ((u8[6] & 0x7f) << 21) | ((u8[7] & 0x7f) << 14) | ((u8[8] & 0x7f) << 7) | (u8[9] & 0x7f);
    p = 10 + tam + ((u8[5] & 0x10) ? 10 : 0);
  }
  const partes = [];
  let ini = p, seg = 0, quadros = 0;
  while (p < u8.length) {
    const q = quadroMp3(u8, p);
    if (!q) { p++; continue; } // lixo ou tag no meio: procura o próximo quadro
    if (seg >= alvoSeg || p + q.tam - ini > maxBytes) { partes.push({ ini, fim: p, seg }); ini = p; seg = 0; }
    seg += q.amostras / q.sr;
    quadros++;
    p += q.tam;
  }
  if (quadros < 10) return null;
  if (p > ini) partes.push({ ini, fim: Math.min(p, u8.length), seg });
  return partes;
}
// Bytes do WAV (PCM) → [{ bytes: Uint8Array com cabeçalho, seg }] ou null.
export function partesWav(u8, { alvoSeg = PARTE_SEG, maxBytes = PARTE_MAX_BYTES } = {}) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const tag = (o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  if (u8.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let o = 12, fmt = null, dIni = -1, dTam = 0;
  while (o + 8 <= u8.length) {
    const id = tag(o), tam = dv.getUint32(o + 4, true);
    if (id === "fmt ") fmt = u8.slice(o + 8, o + 8 + tam);
    if (id === "data") { dIni = o + 8; dTam = Math.min(tam, u8.length - dIni); break; }
    o += 8 + tam + (tam & 1);
  }
  if (!fmt || dIni < 0) return null;
  const fv = new DataView(fmt.buffer);
  const byteRate = fv.getUint32(8, true), align = fv.getUint16(12, true) || 1;
  if (!byteRate) return null;
  let passo = Math.min(alvoSeg * byteRate, maxBytes - 44 - fmt.length);
  passo -= passo % align;
  const partes = [];
  for (let i = 0; i < dTam; i += passo) {
    const n = Math.min(passo, dTam - i);
    const out = new Uint8Array(12 + 8 + fmt.length + 8 + n);
    const w = new DataView(out.buffer);
    out.set([82, 73, 70, 70], 0); w.setUint32(4, out.length - 8, true); out.set([87, 65, 86, 69], 8);
    out.set([102, 109, 116, 32], 12); w.setUint32(16, fmt.length, true); out.set(fmt, 20);
    const d = 20 + fmt.length;
    out.set([100, 97, 116, 97], d); w.setUint32(d + 4, n, true); out.set(u8.subarray(dIni + i, dIni + i + n), d + 8);
    partes.push({ bytes: out, seg: n / byteRate });
  }
  return partes;
}
// Arquivo importado → [{ blob, seg|null }]. Um item só quando não dá (ou não precisa) cortar.
export async function partesDoArquivo(arquivo) {
  const nome = String(arquivo.name || "").toLowerCase();
  const tipo = String(arquivo.type || "").toLowerCase();
  const ehMp3 = /mpeg|mp3/.test(tipo) || nome.endsWith(".mp3");
  const ehWav = /wav/.test(tipo) || nome.endsWith(".wav");
  const ehAac = /mp4|m4a|aac/.test(tipo) || /\.(m4a|mp4|aac)$/.test(nome);
  if (!ehMp3 && !ehWav && !ehAac) return [{ blob: arquivo, seg: null }];
  const u8 = new Uint8Array(await arquivo.arrayBuffer());
  if (ehAac) {
    const p = u8[0] === 0xff || (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) ? partesAdts(u8) : partesM4a(u8);
    if (p && p.length) return p.map((x) => ({ blob: new Blob([x.bytes], { type: "audio/aac" }), seg: x.seg }));
  } else if (ehMp3) {
    const p = partesMp3(u8);
    if (p && p.length) return p.map((x) => ({ blob: new Blob([u8.subarray(x.ini, x.fim)], { type: "audio/mpeg" }), seg: x.seg }));
  } else {
    const p = partesWav(u8);
    if (p && p.length) return p.map((x) => ({ blob: new Blob([x.bytes], { type: "audio/wav" }), seg: x.seg }));
  }
  return [{ blob: arquivo, seg: null }];
}

// Blob → base64 (sem o prefixo data:), para mandar à IA.
export async function blobParaBase64(blob) {
  const url = await paraDataURL(blob);
  return String(url).slice(String(url).indexOf(",") + 1);
}

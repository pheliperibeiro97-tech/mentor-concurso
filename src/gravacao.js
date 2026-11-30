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

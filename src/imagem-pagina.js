// Imagem dentro da página do Caderno (F76). Ela vai comprimida no próprio texto da página (data:), e não como
// arquivo à parte: assim sincroniza, entra na cópia de segurança e na impressão junto com a página. Redesenhar no
// canvas também tira os dados escondidos da foto (local, aparelho).
export const RE_IMG_PAGINA = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const LADO_MAX = 1280, ALTURA_MAX = 1800, ALVO = 240000; // ALVO em caracteres: cerca de 180 KB

export const ehImagem = (f) => !!f && (/^image\//.test(f.type || "") || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || ""));

async function desenhavel(file) {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (_) { /* tenta pelo <img> */ }
  const url = URL.createObjectURL(file);
  try {
    const i = new Image();
    i.src = url;
    await i.decode();
    return i;
  } catch (_) {
    throw new Error(/hei[cf]/i.test(`${file.type} ${file.name || ""}`) ? "este aparelho não abre fotos HEIC; salve como JPG ou tire um print" : "o formato não é aceito ou o arquivo está danificado");
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

export async function imagemParaPagina(file) {
  const fonte = await desenhavel(file);
  const w0 = fonte.width || fonte.naturalWidth, h0 = fonte.height || fonte.naturalHeight;
  if (!w0 || !h0) throw new Error("a imagem está vazia");
  let k = Math.min(1, LADO_MAX / w0, ALTURA_MAX / h0), melhor = "";
  try {
    for (let v = 0; v < 6; v++, k *= 0.8) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
      const x = c.getContext("2d");
      x.imageSmoothingQuality = "high";
      x.drawImage(fonte, 0, 0, c.width, c.height);
      const png = c.toDataURL("image/png"); // print de texto fica nítido e às vezes já é pequeno
      if (png.length <= ALVO / 2) return png;
      for (const q of [0.86, 0.72, 0.58]) {
        let d = c.toDataURL("image/webp", q);
        if (!d.startsWith("data:image/webp")) { // Safari não grava WebP: JPEG, com fundo branco no lugar do transparente
          x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
          d = c.toDataURL("image/jpeg", q);
        }
        melhor = d;
        if (d.length <= ALVO) return d;
      }
    }
  } finally { if (fonte.close) fonte.close(); }
  return melhor;
}

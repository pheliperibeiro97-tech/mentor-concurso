# Arquivos de teste da leitura com IA (v0.24l): PDFs escaneados/mistos, imagens, pptx com imagens.
import os, io, random
import pymupdf
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.util import Inches

# Uso: py -3 dev/fixtures-office/gerar-leitura.py   (pip install pymupdf python-pptx pillow)
# Pequenos versionados nesta pasta; o PDF escaneado grande (35 MB) vai para .gerados/ (fora do git).
AQUI = os.path.dirname(os.path.abspath(__file__))
OUT = AQUI
GRANDES = os.path.join(AQUI, ".gerados"); os.makedirs(GRANDES, exist_ok=True)
random.seed(7)

def img_texto(txt, w=1240, h=1754, ruido=0):
    im = Image.new("RGB", (w, h), "white"); d = ImageDraw.Draw(im)
    try: f = ImageFont.truetype("arial.ttf", 34)
    except Exception: f = ImageFont.load_default()
    y = 120
    for linha in txt.split("\n"):
        d.text((100, y), linha, fill="black", font=f); y += 56
    if ruido:
        px = im.load()
        for _ in range(ruido):
            x, yy = random.randrange(w), random.randrange(h); c = random.randrange(256); px[x, yy] = (c, c, c)
    b = io.BytesIO(); im.save(b, "JPEG", quality=95 if ruido else 80); return b.getvalue()

# PDF misto: p.1 e p.2 com texto (p.2 também com figura grande), p.3–5 escaneadas
doc = pymupdf.open()
for n in (1, 2):
    pg = doc.new_page(width=595, height=842)
    pg.insert_text((60, 80), f"Página {n}: texto digital sobre prescrição e decadência no Código Civil.", fontsize=11)
    pg.insert_textbox(pymupdf.Rect(60, 100, 535, 300), "A prescrição extingue a pretensão (art. 189). " * 6, fontsize=10)
    if n == 2:
        pg.insert_image(pymupdf.Rect(60, 320, 535, 760), stream=img_texto("FIGURA: QUADRO DE PRAZOS\n3 anos: reparação civil\n5 anos: dívida líquida", 1200, 1100))
for n in (3, 4, 5):
    pg = doc.new_page(width=595, height=842)
    pg.insert_image(pg.rect, stream=img_texto(f"PÁGINA ESCANEADA {n}\nInterrupção da prescrição: art. 202 do CC.\nSó ocorre uma vez."))
doc.save(os.path.join(OUT, "misto.pdf")); doc.close()

# PDF só escaneado (3 páginas)
doc = pymupdf.open()
for n in (1, 2, 3):
    pg = doc.new_page(width=595, height=842)
    pg.insert_image(pg.rect, stream=img_texto(f"APOSTILA ESCANEADA - PÁGINA {n}\nDecadência convencional e legal."))
doc.save(os.path.join(OUT, "escaneado.pdf")); doc.close()

# PDF escaneado GRANDE (> 14 MB), 16 páginas com ruído
doc = pymupdf.open()
for n in range(1, 17):
    pg = doc.new_page(width=595, height=842)
    pg.insert_image(pg.rect, stream=img_texto(f"VOLUME GRANDE - PÁGINA {n}\nTexto escaneado com ruído.", ruido=900000))
doc.save(os.path.join(GRANDES, "escaneado-grande.pdf"), deflate=False); doc.close()

# Imagem solta (foto de anotação)
open(os.path.join(OUT, "anotacao.jpg"), "wb").write(img_texto("ANOTAÇÃO: prazo decadencial não se suspende\nnem se interrompe (art. 207).", 1200, 600))

# PPTX: slide 1 texto; slide 2 imagem legível (quadro); slides 1–3 com o mesmo logotipo
logo = os.path.join(OUT, "_logo.jpg"); open(logo, "wb").write(img_texto("LOGO CURSINHO", 400, 160, ruido=20000))
quadro = os.path.join(OUT, "_quadro.jpg"); open(quadro, "wb").write(img_texto("QUADRO: prescrição x decadência\nPretensão | Direito potestativo", 1200, 500))
p = Presentation()
s1 = p.slides.add_slide(p.slide_layouts[1]); s1.shapes.title.text = "Prazos"; s1.placeholders[1].text_frame.text = "Introdução"
s1.shapes.add_picture(logo, Inches(8), Inches(0.2), Inches(1.5))
s2 = p.slides.add_slide(p.slide_layouts[6]); s2.shapes.add_picture(quadro, Inches(0.5), Inches(1.5), Inches(9)); s2.shapes.add_picture(logo, Inches(8), Inches(0.2), Inches(1.5))
s3 = p.slides.add_slide(p.slide_layouts[5]); s3.shapes.title.text = "Encerramento"; s3.shapes.add_picture(logo, Inches(8), Inches(0.2), Inches(1.5))
p.save(os.path.join(OUT, "aula-imagens.pptx"))
os.remove(logo); os.remove(quadro)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)))

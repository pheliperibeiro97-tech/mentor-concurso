# PDF sintético com TEXTO INVISÍVEL (v0.36.2). Escrito à mão, sem dependências: cada caso exercita
# uma regra de src/pdf-invisivel.js.
#   Uso: py -3 dev/fixtures-office/gerar-invisivel.py   → dev/fixtures-office/texto-invisivel.pdf
# Página 1 (o que SAI):  LOREMDIRETO (ca 0 direto) · LOREMGRUPO (grupo de transparência chamado com
#   ca 0 e texto com ca 1 lá dentro, como na apostila real).
# Página 1 (o que FICA): texto comum · OCR em modo 3 · título branco · texto meio transparente ·
#   form SEM grupo chamado com ca 0 mas que volta a ca 1 por dentro (pela especificação, aparece).
# Página 2: sem nada invisível (o filtro não pode mexer).
import os

AQUI = os.path.dirname(os.path.abspath(__file__))

def tx(y, s, pre=""):
    tr = ("" if "Tr" in pre else "0 Tr") + ("" if "rg" in pre else " 0 g")
    return f"BT {tr} {pre} /F1 12 Tf 72 {y} Td ({s}) Tj ET\n"

pag1 = (
    tx(760, "Texto visivel de teoria sobre prescri\\347\\343o.")
    + "q /GSzero gs " + tx(740, "LOREMDIRETO invisivel por ca zero.") + "Q\n"
    + "q /GSzero gs /FmGrupo Do Q\n"
    + tx(700, "Camada de OCR em modo tres fica.", "3 Tr")
    + tx(680, "Titulo branco fica.", "1 1 1 rg")
    + "q /GSmeia gs " + tx(660, "Texto meio transparente fica.") + "Q\n"
    + "q /GSzero gs /FmSemGrupo Do Q\n"
    + tx(620, "Ultima linha visivel da pagina um.")
)
grupo = "/GSum gs " + tx(720, "LOREMGRUPO escondido no grupo de transparencia.")
semgrupo = "/GSum gs " + tx(640, "FORMSEMGRUPO aparece porque volta a ca um.")
pag2 = tx(760, "Pagina dois sem nada escondido.") + tx(740, "Texto visivel de teoria sobre prescri\\347\\343o.")

objs = []
def add(o):
    objs.append(o); return len(objs)

fonte = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
gz = add("<< /Type /ExtGState /ca 0 /CA 0 >>")
gu = add("<< /Type /ExtGState /ca 1 /CA 1 >>")
gm = add("<< /Type /ExtGState /ca 0.5 /CA 0.5 >>")
def stream(dic, corpo):
    b = corpo.encode("latin-1")
    return f"<< {dic} /Length {len(b)} >>\nstream\n".encode("latin-1") + b + b"\nendstream"
res_form = f"/Resources << /Font << /F1 {fonte} 0 R >> /ExtGState << /GSum {gu} 0 R >> >>"
fg = add(stream(f"/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Group << /S /Transparency >> {res_form}", grupo))
fs = add(stream(f"/Type /XObject /Subtype /Form /BBox [0 0 595 842] {res_form}", semgrupo))
res = f"<< /Font << /F1 {fonte} 0 R >> /ExtGState << /GSzero {gz} 0 R /GSmeia {gm} 0 R >> /XObject << /FmGrupo {fg} 0 R /FmSemGrupo {fs} 0 R >> >>"
c1 = add(stream("", pag1))
c2 = add(stream("", pag2))
paginas = len(objs) + 3
p1 = add(f"<< /Type /Page /Parent {paginas} 0 R /MediaBox [0 0 595 842] /Resources {res} /Contents {c1} 0 R >>")
p2 = add(f"<< /Type /Page /Parent {paginas} 0 R /MediaBox [0 0 595 842] /Resources {res} /Contents {c2} 0 R >>")
assert add(f"<< /Type /Pages /Kids [{p1} 0 R {p2} 0 R] /Count 2 >>") == paginas
cat = add(f"<< /Type /Catalog /Pages {paginas} 0 R >>")

out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
pos = []
for i, o in enumerate(objs, 1):
    pos.append(len(out))
    out += f"{i} 0 obj\n".encode() + (o if isinstance(o, bytes) else o.encode("latin-1")) + b"\nendobj\n"
xref = len(out)
out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
for p in pos: out += f"{p:010d} 00000 n \n".encode()
out += f"trailer\n<< /Size {len(objs) + 1} /Root {cat} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
with open(os.path.join(AQUI, "texto-invisivel.pdf"), "wb") as f: f.write(out)
print("ok", len(out), "bytes")

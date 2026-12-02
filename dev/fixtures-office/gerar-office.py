# Arquivos de teste para planilha/CSV/apresentação (v0.24l). Dados sintéticos.
import os, re, zipfile, io, shutil, datetime
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.drawing.image import Image as XLImage
from PIL import Image as PILImage, ImageDraw
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE

# Uso: py -3 dev/fixtures-office/gerar-office.py   (pip install openpyxl python-pptx pillow)
# Os pequenos ficam versionados nesta pasta; os grandes/problemáticos vão para .gerados/ (fora do git).
AQUI = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(AQUI, ".gerados"); os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, "_img.png")
im = PILImage.new("RGB", (240, 120), "#dfe8e1"); ImageDraw.Draw(im).text((10, 50), "TEXTO DENTRO DA IMAGEM", fill="black"); im.save(png)

# ---------- XLSX
wb = Workbook()
ws = wb.active; ws.title = "Prazos"
ws.append(["Instituto", "Prazo (anos)", "Base legal", "Vigência desde", "Meses", "Taxa"])
ws.append(["Prescrição geral", 10, "art. 205, CC", datetime.date(2003, 1, 11), "=B2*12", 0.1])
ws.append(["Reparação civil", 3, "art. 206, §3º, V, CC", datetime.date(2003, 1, 11), "=B3*12", 0.035])
ws.append(["Cobrança de dívida líquida", 5, "art. 206, §5º, I, CC", datetime.date(2003, 1, 11), "=B4*12", None])
ws.append(["Divisão por zero (erro)", 0, "", None, "=1/0", None])
ws.append(["Fórmula sem resultado salvo", 1, "", None, "=B6*12", None])
for r in range(2, 5): ws.cell(r, 4).number_format = "DD/MM/YYYY"
for r in range(2, 4): ws.cell(r, 6).number_format = "0.0%"
g = wb.create_sheet("Gráfico")
g.append(["Banca", "Questões"]); [g.append(x) for x in [["FGV", 40], ["Cebraspe", 35], ["Vunesp", 22]]]
ch = BarChart(); ch.add_data(Reference(g, min_col=2, min_row=1, max_row=4), titles_from_data=True); g.add_chart(ch, "D2")
g.add_image(XLImage(png), "D20")
wb.create_sheet("Vazia")
o = wb.create_sheet("Oculta"); o.append(["Anotação oculta", "conferir"]); o.sheet_state = "hidden"
sem = wb.create_sheet("Sem cabeçalho"); sem.append([1, 2, 3]); sem.append([4, 5, 6])
caminho = os.path.join(AQUI, "prazos.xlsx"); wb.save(caminho)
# grava resultados "salvos pelo Excel" em 3 fórmulas e o erro #DIV/0!; a de B6 fica sem resultado
z = zipfile.ZipFile(caminho); arqs = {n: z.read(n) for n in z.namelist()}; z.close()
nome_aba = "xl/worksheets/sheet1.xml"; x = arqs[nome_aba].decode()
for cel, val in [("E2", "120"), ("E3", "36"), ("E4", "60")]:
    x = re.sub(rf'(<c r="{cel}"[^>]*>)(<f>[^<]*</f>)(<v>\s*</v>|<v/>)?', rf'\1\2<v>{val}</v>', x)
x = re.sub(r'<c r="E5"([^>]*)>(<f>[^<]*</f>)(<v>\s*</v>|<v/>)?', r'<c r="E5" t="e"\1>\2<v>#DIV/0!</v>', x)
x = re.sub(r'(<c r="E6"[^>]*>)(<f>[^<]*</f>)(<v>\s*</v>|<v/>)', r'\1\2', x)
arqs[nome_aba] = x.encode()
with zipfile.ZipFile(caminho, "w", zipfile.ZIP_DEFLATED) as z:
    for n, b in arqs.items(): z.writestr(n, b)

wb2 = Workbook(); wb2.active.title = "Plan1"; wb2.save(os.path.join(AQUI, "planilha-sem-dados.xlsx"))

# ---------- PPTX
p = Presentation()
s1 = p.slides.add_slide(p.slide_layouts[1])
s1.shapes.title.text = "Prescrição e decadência"
tf = s1.placeholders[1].text_frame; tf.text = "Prescrição extingue a pretensão"
para = tf.add_paragraph(); para.text = "Atinge direitos subjetivos prestacionais"; para.level = 1
para = tf.add_paragraph(); para.text = "Decadência extingue o direito potestativo"
s1.notes_slide.notes_text_frame.text = "Lembrar: prazo prescricional só por lei."
s2 = p.slides.add_slide(p.slide_layouts[5]); s2.shapes.title.text = "Quadro comparativo"
t = s2.shapes.add_table(3, 2, Inches(1), Inches(2), Inches(6), Inches(1.5)).table
for i, (a, b) in enumerate([("Prescrição", "Decadência"), ("Pretensão", "Direito potestativo"), ("Admite suspensão", "Em regra, não")]):
    t.cell(i, 0).text = a; t.cell(i, 1).text = b
s3 = p.slides.add_slide(p.slide_layouts[5]); s3.shapes.title.text = "Incidência nas provas"
s3.shapes.add_picture(png, Inches(1), Inches(2))
cd = CategoryChartData(); cd.categories = ["FGV", "Cebraspe"]; cd.add_series("Questões", (40, 35))
s3.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(5), Inches(2), Inches(4), Inches(3), cd)
s4 = p.slides.add_slide(p.slide_layouts[6]); s4.shapes.add_picture(png, Inches(1), Inches(1))
s5 = p.slides.add_slide(p.slide_layouts[1]); s5.shapes.title.text = "Slide oculto"; s5.placeholders[1].text_frame.text = "Conteúdo de apoio"
s5._element.set("show", "0")
p.save(os.path.join(AQUI, "aula-prescricao.pptx"))

# ---------- CSV (Windows-1252, ponto e vírgula, célula com quebra de linha)
csv = 'Súmula;Tribunal;Enunciado\r\n"Súmula 106";STJ;"Proposta a ação no prazo fixado para o seu exercício, a demora na citação, por motivos inerentes ao mecanismo da Justiça, não justifica o acolhimento da arguição de prescrição ou decadência."\r\n"Súmula 150";STF;"Prescreve a execução no mesmo prazo de prescrição da ação."\r\n"Súmula 85";STJ;"Nas relações jurídicas de trato sucessivo...\r\nsegunda linha do enunciado"\r\n'
open(os.path.join(AQUI, "sumulas.csv"), "wb").write(csv.encode("cp1252"))
open(os.path.join(OUT, "texto.txt"), "w", encoding="utf-8").write("Anotação em texto puro sobre interrupção da prescrição (art. 202, CC).")
# CSV grande (passa de 2 milhões de caracteres)
with open(os.path.join(OUT, "grande.csv"), "w", encoding="utf-8") as f:
    f.write("n,texto\n")
    for i in range(1, 40001): f.write(f"{i},linha de teste número {i} com algum texto para ocupar espaço e passar do limite\n")
# arquivos-problema
open(os.path.join(OUT, "vazio.xlsx"), "wb").close()
b = open(caminho, "rb").read(); open(os.path.join(OUT, "cortado.xlsx"), "wb").write(b[: len(b) // 2])
open(os.path.join(OUT, "corrompido.pptx"), "wb").write(os.urandom(5000))
open(os.path.join(OUT, "antigo.xls"), "wb").write(b"\xd0\xcf\x11\xe0" + os.urandom(2000))
with open(os.path.join(OUT, "enorme.csv"), "wb") as f: f.seek(41 * 1024 * 1024); f.write(b"\n")
# .xlsm: a mesma planilha com um vbaProject.bin (macro de mentira; o app nunca executa macros)
zi = zipfile.ZipFile(caminho); arqs = {n: zi.read(n) for n in zi.namelist()}; zi.close()
ct = arqs["[Content_Types].xml"].decode().replace("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml", "application/vnd.ms-excel.sheet.macroEnabled.main+xml").replace("</Types>", '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>')
arqs["[Content_Types].xml"] = ct.encode(); arqs["xl/vbaProject.bin"] = bytes([0xD0, 0xCF, 0x11, 0xE0]) + b'Sub AutoOpen(): Shell "calc.exe": End Sub ' * 20
with zipfile.ZipFile(os.path.join(AQUI, "prazos-macro.xlsm"), "w", zipfile.ZIP_DEFLATED) as z:
    for n, b in arqs.items(): z.writestr(n, b)
os.remove(png)
print(sorted(os.listdir(AQUI)), sorted(os.listdir(OUT)))

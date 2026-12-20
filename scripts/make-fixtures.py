# Faz 0 test PDF'leri üretir (reportlab, BSD). Çalıştır: python scripts/make-fixtures.py
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import os
F = "src/pdf-engine/fonts/"
pdfmetrics.registerFont(TTFont("LibSerif", F + "LiberationSerif-Regular.ttf"))
pdfmetrics.registerFont(TTFont("LibSans", F + "LiberationSans-Regular.ttf"))
W, H = A4
P1 = "Sayın Müdürlüğe, çalışanların şirket içi iş güvenliği eğitimi ığdır İstanbul"
P2 = "Ödeme günü ğüşiöç ĞÜŞİÖÇ IıİiÇ planlandığı gibi cuma günü yapılacaktır."

# 1) Subset gömülü fontlu (Word çıktısına benzer, TrueType subset)
c = canvas.Canvas("tests/fixtures/subset-tr.pdf", pagesize=A4)
c.setFont("LibSerif", 14); c.drawString(72, H-100, "Resmi Yazı Başlığı")
c.setFont("LibSerif", 11); c.drawString(72, H-130, P1); c.drawString(72, H-146, P2)
c.setStrokeColorRGB(.2,.2,.8); c.line(72, H-160, 500, H-160)
c.save()

# 2) Standart-14 (gömülü font yok). Not: Helvetica WinAnsi Türkçe ğ,ş,ı,İ içermez; bilinçli.
c = canvas.Canvas("tests/fixtures/standard14.pdf", pagesize=A4)
c.setFont("Helvetica", 12); c.drawString(72, H-100, "Standard fourteen Helvetica line to edit")
c.setFont("Times-Roman", 12); c.drawString(72, H-130, "Times Roman second line for the test")
c.save()

# 3) Çok sütunlu
c = canvas.Canvas("tests/fixtures/two-columns.pdf", pagesize=A4)
c.setFont("LibSans", 10)
for i in range(12):
    c.drawString(60, H-100-i*14, f"Sol sütun satır {i+1}: şğıöüç İstanbul")
    c.drawString(320, H-100-i*14, f"Sağ sütun satır {i+1}: ÇĞİÖŞÜ Ankara")
c.save()
print("tamam")

# 4) 300 sayfalık belge (performans)
c = canvas.Canvas("tests/fixtures/big-300.pdf", pagesize=A4)
for p in range(300):
    c.setFont("LibSans", 11)
    for i in range(45):
        c.drawString(60, H-60-i*15, f"Sayfa {p+1} satır {i+1}: Türkçe karakterler çğıİöşü ve uzun bir cümle örneği burada yer alır.")
    c.showPage()
c.save()

# 5) Görselli belge + eklenecek PNG/JPG
from PIL import Image
import colorsys
im = Image.new("RGB", (200, 100))
for x in range(200):
    for y in range(100):
        im.putpixel((x, y), (x + 20, y * 2, 150))
im.save("tests/fixtures/logo.png"); im.save("tests/fixtures/logo.jpg", quality=90)
c = canvas.Canvas("tests/fixtures/with-image.pdf", pagesize=A4)
c.setFont("LibSans", 12); c.drawString(72, H-80, "Görselli belge: şğıİöüç")
c.drawImage("tests/fixtures/logo.png", 100, H-300, width=200, height=100)
c.showPage(); c.setFont("LibSans", 12); c.drawString(72, H-80, "İkinci sayfa"); c.showPage()
c.setFont("LibSans", 12); c.drawString(72, H-80, "Üçüncü sayfa"); c.save()

# 6) Saydam imza PNG (RGBA)
sig = Image.new("RGBA", (240, 90), (0, 0, 0, 0))
from PIL import ImageDraw
d = ImageDraw.Draw(sig)
d.line([(10, 70), (50, 15), (80, 70), (120, 20), (160, 75), (230, 30)], fill=(10, 30, 140, 255), width=5)
sig.save("tests/fixtures/sig.png")

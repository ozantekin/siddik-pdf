# Sentetik (kişisel veri içermeyen) fixture üretici. Kullanım: python3 make_rich.py  (reportlab gerekir)
# Ardından: node tests/fixtures/_gen/add_extras.mjs  (ek dosya + not açıklaması ekler)
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.pdfencrypt import StandardEncryption
import os
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, "..")

c = canvas.Canvas(os.path.join(out, "rich-base.pdf"), pagesize=A4)
c.setTitle("Zengin Deneme Belgesi"); c.setAuthor("Sıddık Test"); c.setSubject("Konu: kayıp testi"); c.setKeywords("pdf, test")
for i, title in enumerate(["Giriş", "Ayrıntılar", "Sonuç"]):
    c.bookmarkPage(f"p{i}"); c.addOutlineEntry(title, f"p{i}", level=0)
    c.setFont("Helvetica", 16); c.drawString(72, 760, f"{title} sayfası {i+1}")
    c.setFont("Helvetica", 11); c.drawString(72, 730, "Düzenlenecek paragraf: Ödeme günü cuma.")
    if i == 0:
        c.linkURL("https://example.com/", (72, 600, 300, 620), relative=0, thickness=0)
        c.drawString(72, 604, "Bağlantı: example.com")
        c.linkRect("", "p2", (72, 560, 300, 580), relative=0, thickness=0)
        c.drawString(72, 564, "Sonuç sayfasına git")
        c.acroForm.textfield(name="ad", tooltip="Ad", x=72, y=480, width=200, height=22, value="Ayse", borderStyle="inset")
        c.acroForm.checkbox(name="onay", tooltip="Onay", x=72, y=440, size=18, checked=True)
    c.showPage()
c.save()

enc = StandardEncryption(userPassword="", ownerPassword="sahip-parolasi", canPrint=1, canModify=0, canCopy=1, canAnnotate=0)
r = canvas.Canvas(os.path.join(out, "restricted.pdf"), pagesize=A4, encrypt=enc)
r.setFont("Helvetica", 14); r.drawString(72, 760, "Düzenleme yasaklı belge"); r.drawString(72, 730, "Sahibi düzenlemeye izin vermiyor."); r.showPage(); r.save()

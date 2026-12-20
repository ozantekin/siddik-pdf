# Yaslı, ortalı ve sağa yaslı paragraflı sentetik PDF (justified.pdf). Kullanım: python3 make_justified.py
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
import os
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
pdfmetrics.registerFont(TTFont('Lib', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'src', 'pdf-engine', 'fonts', 'LiberationSans-Regular.ttf')))
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "justified.pdf")
txt = ("Bu paragraf iki yana yaslı olarak dizilmiştir. Satır sonları ve boşluklar belge düzenlenirken korunmalıdır; "
       "aksi halde sayfanın görünümü bozulur ve kullanıcı yaptığı küçük bir düzeltmenin tüm paragrafı değiştirdiğini görür. "
       "Şğıöçü harfleri de denenir, böylece Türkçe karakterler satır başında ve sonunda doğru kalır.")
j = ParagraphStyle("j", fontName="Lib", fontSize=11, leading=17, alignment=TA_JUSTIFY)
c = ParagraphStyle("c", parent=j, alignment=TA_CENTER, leading=14)
r = ParagraphStyle("r", parent=j, alignment=TA_RIGHT, leading=14)
SimpleDocTemplate(out, pagesize=A4, leftMargin=72, rightMargin=72, topMargin=72).build(
  [Paragraph(txt, j), Spacer(1, 30), Paragraph(txt, c), Spacer(1, 30), Paragraph(txt, r)])

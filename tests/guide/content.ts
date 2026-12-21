/** Test rehberinin tek kaynağı: hem .md hem tek sayfalık PDF buradan üretilir. */
export const TITLE = "Sıddık PDF — Deneme Rehberi";
export const INTRO = "Merhaba! Bu program, PDF'lerdeki yazıları değiştirmenizi sağlar. Aşağıdaki işleri kendi dosyalarınızla deneyin. Bir şey olmazsa veya yanlış olursa suç sizde değil, programda. Toplam 15–20 dakika.";
export const SETUP = [
  "Size gönderilen kurulum dosyasına (SiddikPDF…exe) çift tıklayın.",
  "Mavi \"Windows bilgisayarınızı korudu\" uyarısı çıkarsa: \"Ek bilgi\" → \"Yine de çalıştır\".",
  "Kur'a basıp bitirin; masaüstündeki \"Sıddık PDF\" simgesiyle açın. (Üstte turuncu TEST yazısını göreceksiniz.)",
];
export const TASKS = [
  "Aç… düğmesiyle kendi bilgisayarınızdan bir PDF açın.",
  "\"Metni Düzenle\"ye basın; bir paragraftaki bir kelimeyi tıklayıp değiştirin.",
  "Bir cümleyi silin.",
  "\"Metin Ekle\" ile sayfada boş bir yere yeni yazı ekleyin.",
  "Bu yazının boyutunu ve rengini değiştirin.",
  "Yaptığınız bir değişikliği geri alın (Ctrl + Z).",
  "Belgede bir kelime arayın (Ctrl + F).",
  "\"Görüntü Ekle\" ile bir resim ekleyin; yerini değiştirin.",
  "\"Sayfaları Düzenle\" ile bir sayfayı döndürün ya da silin.",
  "\"İmza\" → \"Yazarak\" ile adınızdan imza yapıp sayfaya koyun.",
  "\"İşaretle\" ile bir kelimeyi vurgulayın, bir kutu çizin.",
  "\"Sıkıştır\"ı deneyin (bu iş için dosyanın kopyasını kullanın).",
  "\"Farklı Kaydet\" ile yeni adla kaydedin; programı kapatıp dosyayı tekrar açın.",
  "Kaydettiğiniz dosyayı Acrobat'ta açın; aynı mı görünüyor?",
];
export const OPTIONAL = "İsterseniz ayrıca: bir formu doldurun (\"Formu Doldur\"), \"Filigran / Sayfa No\" ile sayfa numarası ekleyin, \"Parola\" ile dosyaya şifre koyun.";
export const QUESTIONS = [
  "Kullanması kolay mıydı? (1 = çok zor … 5 = çok kolay)",
  "Yazılar orijinaline benziyor mu? (1–5)",
  "Acrobat'ın yerine kullanır mısınız? (1–5)",
  "Eksik olan en önemli şey ne?",
  "Genel yorumunuz:",
];
export const PROBLEM = [
  "Bir sorun olursa: Yardım → \"Sorun Bildir…\" → birkaç kelime yazın → \"Paketi Hazırla\".",
  "Masaüstünde \"SiddikPDF-Sorun-…\" dosyası oluşur; onu WhatsApp ile bana gönderin.",
  "Belgenizi göndermek isteyip istemediğiniz size kalmış; kutuyu siz işaretlersiniz.",
];

export function toMarkdown(): string {
  const L: string[] = [`# ${TITLE}`, "", INTRO, "", "## 1. Kurulum", ""];
  SETUP.forEach((s, i) => L.push(`${i + 1}. ${s}`));
  L.push("", "## 2. Görevler", "", "Her görevden sonra ✅ (oldu) ya da ❌ (olmadı) yazın. Takıldığınız yeri \"Not\" satırına yazın.", "");
  TASKS.forEach((t, i) => L.push(`**${i + 1}.** ${t}  `, `   ☐ ✅ Oldu   ☐ ❌ Olmadı   Not: ______________________`, ""));
  L.push(OPTIONAL, "", "## 3. Genel sorular", "");
  QUESTIONS.forEach((q) => L.push(`- ${q}  ______________________`));
  L.push("", "## 4. Bir sorun olursa", "");
  PROBLEM.forEach((p) => L.push(`- ${p}`));
  L.push("");
  return L.join("\n");
}

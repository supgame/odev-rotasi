# Aslan, T-Rex ve at daha erkeksi (4 Ara 2026 gece)

Kullanıcı (dükkân ekranına bakarak): "aslan trex falan bunları az daha erkeksi yap."
Şu anki çizimler çok pastel-bebeksi. Hedef: aynı çocuk kitabı çizgisi, ama daha cesur, güçlü, "havalı" bir erkek çocuğun seçeceği hayvan. Sevimli kalsın, korkunç olmasın.

| tür | yeni görünüm |
|---|---|
| lion (Aslan) | daha iri ve gür, koyu turuncu-kızıl kenarlı altın yele; daha belirgin kaşlar, kendinden emin hafif gülümseme; pastel krem yerine sıcak doygun altın gövde; göğüs açık, duruş dik |
| trex (T-Rex) | koyu orman yeşili gövde, sırtta koyu yeşil-lacivert şeritler, açık yeşil karın; daha güçlü çene, ağızda küçük beyaz dişlerle sırıtış; kalın bacaklar, kararlı duruş (bebek dinozor değil, "genç kral") |
| horse (At) | midilli değil, genç aygır: daha uzun bacak ve boyun, koyu kestane gövde, siyah dalgalı yele ve kuyruk, alında beyaz akıtma; asil duruş |

## Yöntem
- Bu üç tür hayvan partisi 1-3'te kanonik çizim + dükkân kartı + etkileşimle bitirildi (aslan kucakta, at burnuyla dokunur, T-Rex çak). `gelistirme/hayvan_parti/` (BRIEF_parti*, ORTAK_KURALLAR.md, kontrol_parti*.py) ve `NOTLAR.md` "Hayvan partisi 1-3", "Uzanma pozu", "Elimde v2" bölümleri tarif. Aynı hattı yeniden çalıştır: yeni kanonik çizim → dükkân kartı → bütün sahneler (yanımda, kucak, temas/etkileşim, avuç/omuz neyse, uzanma, Elimde tepkileri `held/pet-frames.json`) bu yeni çizimden türesin. **Dükkândaki hayvan sahnedekiyle birebir aynı olmalı** (kullanıcının eski şikâyeti).
- Çizim built-in image_gen ile, aynı stil referansları; **GPT Astra kullanma**. Çizim sayısını az tut.
- id'ler değişmez (`lion`, `trex`, `horse`), satın alımlar korunur. Eski görseller üstüne yazılır; eski hamları `kaynak/imagegen/erkeksi_hayvan/eski/` altına taşı ki geri dönülebilsin.
- Diğer türlerin ve bütün diğer grafiklerin SHA-256'sı değişmesin. Yüz parçalarıyla ilgili dosyalara (features/, eshape, brow, gender.ts) dokunma: o iş senden önce bitti.

## Kabul
- `kaynak/onizleme_erkeksi_hayvan.png`: her tür için eski/yeni dükkân kartı yan yana, sonra bütün sahneleri (her poz × 3 kıyafet × açık/koyu ten), 160 px. Gözle bak: kesik, eski çizimden kalma parça, kart-sahne farkı, el-hayvan temas kayması varsa düzelt.
- Etkileşim animasyonları (çak, burun, kucak tepkisi) yeni çizimle hizalı.
- `npm run build`, `npm run lint` temiz.
- `NOTLAR.md`'ye "Erkeksi hayvanlar" bölümü, `erkeksi_hayvan.bitti`.

Tarayıcı açma, commit atma. `src/index.css`, `src/student/*.css` ve `src/ui/` dosyalarına dokunma.

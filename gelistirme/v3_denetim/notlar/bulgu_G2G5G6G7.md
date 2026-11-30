# Göz denetimi: G2, G5, G6, G7 (29 Kas 2026)

Ekranlar: `gelistirme/v3_denetim/telefon/G2G5G6G7/` (`temiz_*` = temsilci temiz, diğerleri bozuk).
Yöntem: `grup_denetle.sh` (PORT=5209) G2 0/1344, G5 0/3024, G6 0/432 şüpheli verdi, yani otomatik tarama bu bozukların **hiçbirini** yakalamadı.
Göz: G2'nin 14 saçı tek tek tabaka.sh ile (14×96 hücre) çekildi; her saç için 4×2 montajlar (~300 px avatar) + şakak şeridi büyütmeleri.
G5'te tehlikeli çiftler tam: başörtüsü × 3 kulak × 6 yüz × 12 şapka, kulaklıklı bere × 3 kulak × 6 yüz × 14 saç, afro × 3 kulak × 6 yüz × 12 şapka,
pilot × 3 kulak, kepçe kulak × 14 saç × 6 yüz (şapkasız), kısa saç × orta kulak × 6 yüz × 12 şapka. G6'nın 432'si tamamı gözle görüldü.
G7: render.ts boyama formülü birebir Python'da kopyalandı; her maske yuvasının en açık, en koyu ve en doygun rengiyle çizildi, şüpheli göz rengi ayrıca tel.sh ile telefonda doğrulandı.

## Kural bazlı bulgular

| # | Eksen değeri / kural | Durum | Neden (görünen) | Etkilenen birleşim | Temsilci dosya |
|---|---|---|---|---|---|
| 1 | **Afro, her şapkada ve şapkasız** | BOZUK | Arka saç katmanı yanaklarda, kulak hizasında **düz yatay kesilmiş koyu blok** gibi bitiyor (şapkasız hâlde bile). | G2: 8 gözlük × 12 şapka = 96 · G5: 6 yüz × 3 kulak × 12 = 216 | `G2G5_afro_arka_sac_duz_kesik_alt_kenar.jpg`, `G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg` (ilk karo) |
| 2 | **Afro × siperlikli şapka** (kep, kova, kovboy, büyücü, korsan) | BOZUK | Şapka siperliği hizasında afronun **bütün genişliği boyunca ince yatay dikiş çizgisi**; üst afro ile alt afro iki parça gibi. | G2: 5 × 8 = 40 · G5: 5 × 18 = 90 (1'in alt kümesi) | `G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg`, `G2_afro_korsan_kep_dikis_tac.jpg`, `G5_afro_uzun_yuz_sapka_dikisi.jpg` |
| 3 | **Taç × bütün saçlar** | BOZUK | Taç açık tepeli, içinden **ten renginde kel kafa** görünüyor; saç taç altında yatay kesik başlıyor, uzun saçta şakakta basamak. | G2: 14 × 8 = 112 · G5: 14 × 18 = 252 | `G2_tac_kel_kafa_duz_kesik_sac.jpg` (1. ve 3. karo) |
| 4 | **Başörtüsü × şapka** (kep, kovboy, korsan, taç, büyücü belirgin; bere/kedi/ayı/kova/pilot/kulaklıklıda da dikiş var) | BOZUK | Başörtüsünün tepesi şapka-altı çizimle değişiyor: alın üstünde **açık ten şeridi + yatay kesik çizgi**, örtü üstten kesik bir başlık gibi duruyor. Şapkasız başörtüsü × 8 gözlük temiz. | G2: 11 × 8 = 88 · G5: 11 × 18 = 198 | `G2_basortusu_sapka_duz_kesik_acik_alin.jpg`, `G5_basortusu_genis_yuz_sapkalar.jpg` |
| 5 | **Uzun saçlar (kâkül uzun, düz uzun, kâküllü bob, dalgalı uzun, örgü) × dar/siperlikli şapka** (kep, kovboy, korsan, bere, pilot, taç) | BOZUK | Şakakta saç **dikdörtgen basamakla kesiliyor**, kesik ile şapka arasında ten rengi boşluk; kovboyda en kötü (iki yanda kare çentik). 29 Kas düzeltmesi (köşeli basamak) bu şapkalarda tam tutmamış. | G2: 5 saç × 6 şapka × 8 = 240 · G5: 5 × 6 × 18 = 540 | `G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg`, `G2_uzun_saclar_sapka_altinda_ozet.jpg`, `G2_sakak_seridi_*.jpg` |
| 6 | Gözlükler (7 biçim) × saç × şapka | temiz | Gözlükler yüzde doğru yerde; siperlik altında gözlük çerçevesi kesilmiyor; göz bandının kayışı şapka altında doğal. | 0 | `temiz_G2_basortusu_gozlukler.jpg` |
| 7 | Kulak (küçük/orta/kepçe) × kulaklıklı bere, pilot, başörtüsü | temiz | Kepçe kulak kulaklık ve örtü altında taşmıyor; şapkasız 14 saçta kulak saçla doğru katmanda. | 0 | `temiz_G5_kepce_kulak_kulaklikli_bere.jpg` |
| 8 | Yüz şekli (6) × saç × şapka | temiz (kendi başına) | Yüz şekli yeni bozukluk getirmiyor; 1-5'teki bozukluklar her yüz şeklinde aynen tekrar ediyor. | 0 ek | `G5_basortusu_genis_yuz_sapkalar.jpg` |
| 9 | G6: 9 ifade × 6 ağız × 8 göz (432) | temiz | Kesik/yama yok. Kalp, yıldız, şaşkın, mutlu-kapalı ve göz kırpma kendi gözünü kullandığı için göz biçimi seçimi bu ifadelerde **etkisiz** (tasarım gereği, bozuk değil). Göz kırpmada kapalı gözün üstünde hafif kapak kıvrımı izi var, kabul. | 0 | `temiz_G6_kalp_goz.jpg`, `temiz_G6_saskin.jpg` |
| 10 | **G7: göz rengi maskesi** (5 göz çizimi; altın, kırmızı, mavi, yeşil, mor, ela, gri, koyu) | BOZUK | Maske irisin yanında **alt göz kapağı çizgisini ve göz beyazının kenarını da boyuyor**: altın gözde sarı benekli çerçeve, kırmızıda pembe kenar (göz "kızarmış" gibi), mavide mavi alt çizgi. Telefonda 240 px'te görünüyor. | 5 çizim × 8 renk = 40 maske-renk; bütün sahnelerde, renkli göz seçen herkes | `G7_goz_rengi_alt_kapak_ve_beyaza_tasma.jpg`, `G7_goz_altin_kirmizi_mavi_telefon.jpg` |
| 11 | G7: saç (14 × ön/şapka-altı), şapka (7 boyalı biçim), gözlük (6 boyalı biçim), kıyafet (8 boyalı), ten (6 yüz), kulak (18) | temiz | Uç renklerde (platin saç, beyaz/limon kıyafet, en açık/koyu ten, pembe/krem şapka) maske taşması yok; açık renklerde parlak yerler doyuyor (%30-60 piksel 255'e kırpılıyor) ama düz beyaz leke gibi değil, kumaş/saç dokusu duruyor, kabul. | 0 | `temiz_G7_sac_platin.jpg`, `temiz_G7_sapka_uc_renkler.jpg`, `temiz_G7_kiyafet_ten_uc_renkler.jpg` |

## Grup başına bozuk (yaklaşık, kurallar çakışıyor)
- **G2 (1344):** ≈ 520 (afro 96 + taç'ın kalan 13 saçı 104 + uzun saç × dar şapka 240 + başörtüsü × şapka 88 − çakışma ≈ 8).
- **G5 (3024):** ≈ 1170 (aynı kurallar × 18 yüz-kulak; yüz/kulak ekseni yeni bozukluk eklemiyor).
- **G6 (432):** 0.
- **G7:** göz maskesi (5 çizim × 8 renk) bozuk; diğer bütün maskeler temiz.

## Not
- Otomatik denetim (`audit.ts`) bu beş kuralın hiçbirini görmüyor: kanat/kesik-kenar kontrolü yalnız şapka altındaki ön saç tepesine bakıyor; arka saç alt kenarı, yatay dikiş, açık tepeli taçtan görünen ten ve göz maskesinin göz kapağına taşması kapsam dışında.
- Gözlük × saç × şapka (G2'nin asıl ekseni) temiz; G2'deki bozukların hepsi saç × şapka kaynaklı, yani G1/G1s'te de olmalı.

# G1 + G1s göz denetimi bulguları (29 Kas 2026)

Kapsam: G1 434 (14 saç × 31 şapka, portre) + G1s 504 (14 saç × 12 biçim × Kucak eski / Kucak v2 / Avuç v2).
Hepsine baktım: tabaka.sh (z=240, 2x) ızgaraları; G1 hücre başına ≈635 px parçalar, G1s baş bölgesi kırpılıp hücre ≈330 px.
Şüphelileri tel.sh (360 px telefon) ile yakından çektim. Otomatik tarama: G1 0 / G1s 0 şüpheli, yani aşağıdakilerin hiçbirini yakalamıyor.
Renk varyantları aynı maskeyle boyandığı için biçim bozukluğu bütün renklerine geçiyor (G1'de 3-4 katı).

Ekranlar: `gelistirme/v3_denetim/telefon/G1/` (BOZUK_*, SUPHE_*, TEMIZ_*).
Not: tel.sh, eq'yu BASE ile birleştirmiyor (kıyafet koyu hoodie, gözler mavi çıkıyor); baş/şapka denetimi için sorun değil.

| # | Kural (eksen) | Durum | Neden | Etkilenen (G1 / G1s) | Temsilci |
|---|---|---|---|---|---|
| A | kovboy (3 renk) × bob, wavy_long, straight_long, bangs_long, braids, headscarf, side_part (short/ponytail'de daha hafif) | BOZUK | Siperliğin altında, alında ten renginde dikdörtgen yama var. Şakaklarda dikey kenarları sert. Saç bu yamanın iki yanında yatay kesiliyor ("yapıştırma" görüntüsü). Üç sahnenin hepsinde aynı. | 21 / 21 | BOZUK_kovboy_straight_long_portre.png, BOZUK_kovboy_bob_kucakeski.png |
| B | taç × 14 saç | BOZUK | Saç taç tabanında düz bir çizgiyle kesiliyor. Taç sivrilerinin arasından kel/ten rengi bir kafa kapağı görünüyor. Kısa saçta (side_part, short, spiky) iki yanda küt saç "kulakçıkları" kalıyor. Bazı uzun saçlarda tabandan yana ince bir çizgi taşıyor. | 14 / 42 | BOZUK_tac_side_part_portre.png, BOZUK_tac_wavy_avucv2.png |
| C | uzun saç (wavy_long, straight_long, bob, bangs_long) × kep, kedi, ayı, taç (ve kısmen bere) | BOZUK | Şapka kenarı hizasında başın iki yanından dışarı ince gri yatay çizgi taşıyor. Saçın yan kenarı şapka altında basamak gibi düz kesik. Kaynağı muhtemelen `hair/*_hat_fill_hat.webp`: y≈186-254'te yarı saydam (alpha<90) yatay satır var. | ≈33 / ≈36 (tahmin) | BOZUK_uzunsac_cizgi_wavy_cat_portre.png, BOZUK_uzunsac_cizgi_kucakv2_wavy_cap.png |
| D | afro × bere (pom), kulaklı, kedi, taç, pilot, ayı, korsan | BOZUK | Hacimli afro şapka altında kayboluyor. Yerine çenenin iki yanında, alt kenarı düz, koyu kahve bloklar ve kulak hizasında kıvırcık kırıntılar kalıyor. Afro, kenar kesilmiş kısa saç gibi duruyor. | 16 / 21 | BOZUK_afro_bear_portre.png, BOZUK_afro_pom_kucakv2.png |
| E | başörtüsü × kep, kova, kovboy, taç | BOZUK (orta) | Başörtüsünün üstü siperlik altında köşeli, düz kesik; şapka örtünün üstüne yapıştırılmış gibi. Bere/kulaklı/ayıda daha doğal duruyor. | 12 / 12 | BOZUK_basortusu_kep_kucakv2.png |
| F | spiky × büyücü, kova | ŞÜPHE (bozuk say) | Dikenler siperliğin iki yanından kanat gibi dışarı taşıyor. Kod bunu VOLUME olarak bilerek açıyor ama 8 yaşındaki çocuk gözüyle garip. | 7 / 6 | SUPHE_spiky_buyucu_portre.png |
| — | space_buns × kep/kova/kovboy/büyücü | temiz | Topuzlar şapkanın yanında, doğal duruyor. | — | — |
| — | curly × siperlikli şapkalar, bun × bütün şapkalar (topuz gizleniyor) | temiz | | — | — |
| — | bere/kulaklı/kedi/ayı/pilot/korsan × kısa-orta saç (short, side_part, ponytail, braids, curly, bun, spiky) | temiz | Şapka oturuyor, kesik yok. | — | TEMIZ_short_pom_portre.png, TEMIZ_braids_earflap_avucv2.png |
| — | saçsız (yok) 14 saç × 3 sahne; tuval tepesi | temiz | Büyücü sivrisi ve bere ponponu dahil hiçbir şapka tuvalden kesik değil. | — | — |
| — | sahne farkı (Kucak eski / v2 / Avuç v2) | — | Bulgular üç sahnede birebir aynı; sahneye özgü yeni bir bozukluk görmedim. | — | — |

Kaba toplam (kurallar çakışıyor; örn. başörtüsü×kovboy hem A hem E): G1 ≈ 95-100 bozuk / 434, G1s ≈ 120-130 bozuk / 504.
Öncelik: B (taç, her saçta) > A (kovboy yaması, çok göze batıyor) > D (afro) > C (ince çizgi, telefonda küçük ama görünüyor) > E > F.

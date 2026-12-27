# Yağmurluk · Avuç pozu

Yerleşik ImageGen'e kaynak yağmurluğun ön orta kısmı verildi. Üstteki iki düğmeyi örnek alarak alt ovalin yerine 44 px arayla yaklaşık 22 px çapında iki koyu sedef düğme çizmesi istendi. Model çıktısından 27 px genişliğinde şerit alındı. Kumaş maskesindeki boşluklar yeni düğme merkezlerine taşındı.

- `girdi.png` kaynak gövdeyi, `girdi-ayrinti.png` gerçek model girdisini ve `imagegen.png` ham model çıktısını saklar.
- `aday-kontrol.png` kaynak gövdeyi, aday gövdeyi ve kumaş maskesini karşılaştırır.
- `bash birlesim.sh` adayları kaydedilmiş ImageGen çiziminden ve `../eski/` arşivinden yeniden üretir. `node denetle.mjs` ölçüyü, alfayı, değişim bölgesini ve dört ayrı maske boşluğunu sınar.

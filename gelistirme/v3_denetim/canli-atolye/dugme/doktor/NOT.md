# Doktor önlüğü · Avuç pozu

Yerleşik ImageGen'e kaynak önlüğün ön orta kısmı verildi. Üstteki fildişi düğmeyi örnek alarak alt ovalin yerine 35 px arayla iki açık renk sedef düğme çizmesi istendi. Model çıktısından 22 px genişliğinde şerit alındı.

- `girdi.png` kaynak görünümü, `girdi-ayrinti.png` gerçek model girdisi ve `imagegen.png` ham model çıktısıdır.
- `aday-kontrol.png` kaynak ve aday ayrıntısını gösterir.
- `bash birlesim.sh` adayı kaydedilmiş ImageGen çiziminden ve `../eski/` arşivinden yeniden üretir. `node denetle.mjs` ölçüyü, alfayı, değişim bölgesini ve düğme aralığını sınar.

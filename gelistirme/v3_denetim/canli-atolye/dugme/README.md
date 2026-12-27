# Avucumda pozunun giysileri

Civciv eldeyken kol ve gövde birleşimine özel sekiz ayrı çizim kullanılır. Düğmeler, çizgiler, cepler ve desenler doğrudan bu poz için işlendi. [Avucumda paftası](../paftalar/10-avucumda.jpg) bütün giysileri öğrenci boyunda gösterir.

| Çizim ve üretim notu | Değişen dosya |
| --- | --- |
| [Aşçı](asci/NOT.md) | Gövde |
| [Ceket](ceket/NOT.md) | Gövde ve kumaş maskesi |
| [Doktor](doktor/NOT.md) | Gövde |
| [Ekose](ekose/NOT.md) | Gövde ve kumaş maskesi |
| [Kot](kot/NOT.md) | Gövde |
| [Pijama](pijama/NOT.md) | Gövde ve kumaş maskesi |
| [Yağmurluk](yagmurluk/NOT.md) | Gövde ve kumaş maskesi |
| [Yelek](yelek/NOT.md) | Gövde |

## Doğrulama

Depo kökünden çalıştırın. İlk komut yalnızca okur. İkinci komut aynı klasördeki [kumaş paftasını](kumas.png) yeniden üretir. Beş satırın her birinde önce ham çizim, ardından iki renk ve üç baskı bulunur.

```sh
klasor=gelistirme/v3_denetim/canli-atolye/dugme
node "$klasor/uygula.mjs"
node "$klasor/kumas.mjs"
```

`eski/` içindeki 32 kaynak, çizimden önceki dört katmanı saklar. Denetim, 512 × 512 ölçüsünü, dış saydamlığı, ilk 312 satırı, ten ve ön katmanı korur. Kaynakla veya onaylanan adayla eşleşmeyen bir dosyada yazma başlamaz.

Onaylanan çizimleri eski dosyaların bulunduğu bir çalışma kopyasına taşımak için `node "$klasor/uygula.mjs" --yaz` çalıştırın. Tek giysi için sonuna klasör adını ekleyin. Örneğin `--yaz ceket` yalnız ceketin gövdesini ve kumaş maskesini işler. Komutu tekrarlamak eşleşen dosyaları değiştirmez.

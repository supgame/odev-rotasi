# Kucağımda ve Avucumda futbol forması

Her poz için yerleşik ImageGen'de ayrı bir düzenleme yapıldı. Girdiler aynı pozun özgün gövdesinden çıktı. Kucağımda girdisi 512 × 512 gövdenin 208 × 144 boyutunda, sol üstü (135, 260) olan kırpımı. Avucumda girdisinin sol üstü (97, 260). Kırpımlar düz kum rengine (`#bbaea1`) oturtuldu. Girdiler ve özgün ImageGen çıktıları `girdi/`, özgün WebP katmanları `eski/` altında duruyor.

- **Kucağımda.** Bu poza ait koyu yakanın iki ucundaki zikzakları, aynı gri boynu ve beyaz omuz şeritlerinin birleşimini takip eden tek, yuvarlak bir yaka bandıyla değiştir. Kırpımın oranını, kumaş kıvrımlarını ve sağ alttaki eli koru. Çıktı `cradle-imagegen.png`.
- **Avucumda.** Bu poza ait iki yırtık kancayı ve V biçimli çentikleri kaldır. Boyun kenarını izleyen tek, dar, yuvarlak forma yakası çiz. İki açık omuz şeridi aynı yerde başlasın. Omuz silüetini, boyun gölgelerini ve kumaş kıvrımlarını koru. Çıktı `palm-imagegen.png`.

PNG'ler Lanczos ile eş oranlı küçültüldü. `uret.py` her poza sabit bir birleştirme maskesi uyguluyor. Yaka çizgisi ve kumaş görüntüsü ImageGen'den geliyor. Yerleşimde ve maskelemede geometrik esnetme yok. Ten maskesi PNG'deki bağlantılı nötr boyun bölgesini, kumaş maskesi yaka parlaklığını ve açık omuz çizgisine geçişi izliyor. Özgün yaka içinde arka plan rengini gösteren yarı saydam kapalı oyuklar dolduruldu. İkinci geçişte her pozun kendi PNG'sinden kum rengi fon ayrıldı ve boynun iki yanındaki dışa açık kancalar da düzeltildi. Bu alfa değişimi yaka uçlarının iki küçük maskesiyle ve özgün sınır etrafındaki 6 piksellik dairesel kuşakla sınırlı. Koyu dikişin ten tarafında kumaş boyası geri çekildi. Böylece koyu ten örneğindeki açık noktalar giderildi. İlk taslağın WebP ve paftaları `.check/yaka-v2/v1/` altında.

## Yeniden üretim

Çalışma ağacının kökünden çalıştır. Betik Pillow 12 ve ImageMagick gerektirir. Pafta betiği projenin Node bağımlılıklarını ve gerçek avatar çizicisini kullanır.

```sh
record=gelistirme/v3_denetim/canli-atolye/yaka/kucak-avuc
python "$record/uret.py"
node "$record/pafta.mjs"
```

Adaylar `.check/yaka-v2/candidate/` altında özgün dosya adlarıyla kayıpsız WebP olarak yazılır. İki ön katman, bayt karşılaştırması için özgün dosyadan aynen kopyalanır. Pafta eski katmanları `eski/` kopyalarından okur ve gerçek üretim dosyalarının yerine aday WebP'leri vererek yeni görünümü çizer.

| Poz | Gövde | Kumaş maskesi | Ten maskesi | İç oyuk alfası | Uç alfası | Değişen alan, X/Y |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Kucağımda | 5.916 | 3.600 | 870 | 433 | 814 | 165–308 / 269–360 |
| Avucumda | 5.952 | 3.138 | 683 | 367 | 892 | 132–269 / 266–352 |

Üretim denetiminde sabit maske dışındaki piksel, yaka uçları dışındaki dış kenar, omuz şeritlerinin korunan gövdesi ve ön katman farkı iki pozda da sıfır. İki boya maskesi gri RGB. Üretim çizicisi, 260 px görünümde beş ten ve kumaş eşleşmesiyle on önce/sonra karşılaştırmasında yaka dışı bir piksel farkı bulmadı. Yukarıdaki sayılar yeniden üretimden sonra `piksel-kontrolu.json` ve `pafta-kontrolu.json` dosyalarında doğrulanabilir. Kucağımda için koyu ten ve sarı forma örneğinde civciv, yakanın iki ucunu da görünür bırakıyor. Bunlar üretici kontrolleridir.

- [260 px önce/sonra paftası](once-sonra-260.png)
- [Yaka ayrıntısı önce/sonra paftası](once-sonra-detay.png)

```text
e07a92ad505ce4a45dbf31b76019e52d1cb35d7c527c4f7a4996a9b30d300a9e  girdi/cradle-imagegen.png
667c4d1ad06c5723ddcfa8f39f8ff06e178598bbeb78170e51944e93cb7500b9  girdi/palm-imagegen.png
```

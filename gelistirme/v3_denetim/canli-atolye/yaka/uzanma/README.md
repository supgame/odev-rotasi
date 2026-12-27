# Uzanma · Uçan Top ve Çizgili Tişört

26 Aralık 2026. Alçak ve orta uzanmadaki dört ayrı gövde resmi için kendi özgün çiziminden başlayan dört yerleşik ImageGen düzenlemesi yapıldı. Futbol formasında çift çentikli yaka, çizgili tişörtte yaka ve üst şeritlerin iki sütunundaki basamaklar onarıldı.

[Kaynak önce/sonra](kaynak-once-sonra.png) · [260 px üretim çizicisi](sahne-once-sonra.png)

Üretim paftasında ilk iki sütun alçak, son iki sütun orta uzanmadır. Her ikili özgün çizim ve aday sırasındadır. İlk iki satır nane ve altın forma, son iki satır iki tenle çizgili tişörttür.

## Tek komutta üretim ve sınama

Proje kökünde ImageMagick ve yüklü Node bağımlılıklarıyla çalıştır. Çıktı dizini yeni olmalı.

```sh
UYUM_AUDIT_MEMORY=1 node gelistirme/v3_denetim/canli-atolye/yaka/uzanma/uret.mjs .check/uzanma-yaka-yeni
```

Komut dört gövde WebP'sini, iki futbol kumaş maskesini ve öğrenci boyundaki karşılaştırma paftasını üretir. Gövde ve kumaş maskeleri mevcut varlık adlarıyla çıkar.

- asil/ dizininde dört gövdenin, dört ten maskesinin ve iki kumaş maskesinin bayt yedeği var. imagegen/ dizinindeki her PNG kendi gövde resminin 350×231+81+275 kırpımıyla ayrı üretildi. [İstemler](istemler.txt) ve [kaynak özetleri](SHA256SUMS) kayıtlı.
- ImageGen, formaların dar yaka bandını ve tişörtlerin yaka ile üst şeritlerini çizdi. Betik resimleri tek oranla küçültüp kendi özgün kırpımına aynı başlangıç noktasında oturtur. Yama maskeleri göğüs ve yaka ile sınırlı. Kumaş boya maskesi yalnız değişen forma alanında güncellenir.
- Gövdelerin dört alfa düzlemi, ten maskelerinin dosyaları, kol ve el bölgeleri ile formanın açık omuz çizgileri korunur. Ten boyası kapsama değeri 2/255'i geçen piksellerde ve dört yöndeki komşularında gövde ya da kumaş maskesi değişmez. Ayrık 1–2/255 değerleri özgün WebP'de kumaş üzerinde de bulunur.
- Çizgili tişörtün iki bozuk sütunundaki en büyük bitişik sütun sıçramaları alçak uzanmada 4/3 pikselden 1/0 piksele, orta uzanmada 4/4 pikselden 1/1 piksele indi. Üretim çizicisinde sekiz örneğin alfa düzlemi özgünüyle birebir eşleşti. Bu örnekler sahne seçimini, gerçek ten ve kumaş maskelerini de doğrular.

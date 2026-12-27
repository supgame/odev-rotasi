# Gol pozu yaka ve çizgi onarımları

Yamal, Yıldız ve Icardi’nin çizgili tişörtlerinde yeşil bantlara giren açık renkli çentikler yumuşatıldı. Yıldız ve Icardi’nin çizgili tişört ve futbol yakalarındaki boyalı basamaklar kesintisiz dikişle birleştirildi.

- `original/` altında özgün beş kıyafet ve iki futbol boya maskesi var.
- `imagegen/` altında her poz ve kıyafet için ayrı ImageGen kaynağı var. Tam istemler `imagegen/istemler.json` dosyasında.
- Her ImageGen çağrısına ilgili özgün 512×512 katmanın `(60, 301, 452, 499)` kesiti verildi. Kesit `#daccbf` üzerinde 784×396 piksel olarak gösterildi.
- `uret.py` kaynak kesiti oranını koruyarak hizalar ve yalnız ilgili RGB yamalarını alır. Özgün alfa, kol birleşimleri ve beyaz omuz şeritleri korunur. Yıldız’da iç yaka açıklığının alfa kesiği de korunur. Futbol boya maskesinin yalnız yeni dikişe karşılık gelen iç bölümü güncellenir.

Pillow 12.3.0 ve libwebp 1.6.0 ile proje kökünden adayları ve karşılaştırmaları üret.

```sh
python gelistirme/v3_denetim/canli-atolye/yaka/gol/uret.py --out .check/yaka-gol/candidate --onizleme .check/yaka-gol
```

Çıktılar hedef `public/av/goal/…` yollarıyla aday klasörüne yazılır. `karsilastirma-260.png` ve `karsilastirma-512.png` sayfalarında sol özgün, sağ yeni katmandır. `boyali-karsilastirma-512.png` iki futbol yakasını uygulamadaki renk hesabıyla mavi, kırmızı ve sarıda gösterir.

Yedi WebP’nin tuval, kayıpsız RGBA, alfa, değişim alanı ve futbol maskesindeki beyaz kumaş kontrolleri geçti. İki ayrı klasöre üretimden sonra `diff -qr` fark bulmadı. Karşılaştırmalar kıyafet katmanlarını gösterir. Tam öğrenci görünümü ayrıca değerlendirilir.

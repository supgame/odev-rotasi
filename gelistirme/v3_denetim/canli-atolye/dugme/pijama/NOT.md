# Avucumda pijama adayı

`imagegen-girdi.png`, `../eski/palm-pajama-body.webp` dosyasının `260x260+44+252` kırpımıdır. Yerleşik ImageGen aynı illüstrasyonda altı uzamış yıldızı ve alttaki krem düğmeyi yeniden çizdi. Araçtan alınan gerçek çıktı `imagegen-cikti.png` dosyasında.

Depo kökünden `node gelistirme/v3_denetim/canli-atolye/dugme/pijama/birlestir.mjs` komutunu çalıştır. Betik yalnız yedi iç bölgede gerçek çizimi birleştirir. Düğme ve kol yıldızının kaynağını sabit piksel kadar kaydırır. Kumaş maskesi bu bölgelerde baskıyı ve düğmeyi boya dışında tutar. Alfayı ve diğer pikselleri doğrular. `once-sonra.png` ve `renkli-once-sonra.png` karşılaştırmaları hazır. Düğme merkezleri yaklaşık (200,356), (195,410), (193,466).

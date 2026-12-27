# Avucumda ceket adayı

`imagegen-girdi.png`, `../eski/palm-blazer-body.webp` dosyasının `241x241+72+271` kırpımıdır. Yerleşik ImageGen uzamış kahverengi düğmeyi ve gömlekteki biçimi bozuk küçük krem düğmeyi aynı illüstrasyonda yeniden çizdi. Gerçek çıktı `imagegen-cikti.png` dosyasında.

Depo kökünden `node gelistirme/v3_denetim/canli-atolye/dugme/ceket/birlestir.mjs` komutunu çalıştır. Betik iki iç düğme bölgesini birleştirir ve kahverengi düğmenin çevresindeki kumaş maskesini yerel olarak eşler. Alfa ve diğer pikseller doğrulanır. `once-sonra.png` ve `renkli-once-sonra.png` karşılaştırmaları hazır. Onarılan merkezler yaklaşık (195,361) ve (185,486).

Krem gömleğin yaka altındaki orta dikişinde ceket boyası görülüyordu. Kaynak gövde rengini okuyarak dikiş ve çevresindeki 312 maske pikseli temizlendi. Yalnız maskeyi üretmek için aynı komuta `--yalniz-maske` ekle. Uygulamanın Canvas çizicisinde mavi, turkuaz ve morla dört dikiş noktası düz gömlek rengiyle, komşu ceket noktası önceki boyalı görüntüyle eşleşti. Renkli karşılaştırma önceki adayın kaydıdır.

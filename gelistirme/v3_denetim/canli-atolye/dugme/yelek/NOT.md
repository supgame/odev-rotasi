# Avucumda yelek adayı

`imagegen-girdi.png`, `../eski/palm-vest-body.webp` dosyasının `241x241+72+271` kırpımının inceleme için 4 kat büyütülmüş hâli. Yerleşik ImageGen bu kırpımda üstteki iki düğmenin hizası, boyu ve aralığıyla uyumlu üç yuvarlak düğme çizdi. Gerçek çıktı `imagegen-cikti.png` dosyasında.

Depo kökünden `node gelistirme/v3_denetim/canli-atolye/dugme/yelek/birlestir.mjs` komutunu çalıştır. Node ve ImageMagick, çıktının yalnız x=182–201 ve y=433–511 içindeki bölümünü gövdeye alır. Betik 512×512 boyutu, alfayı ve görünür farkın sınırını doğrular. `once-sonra.png` yakın plan karşılaştırmadır. `cmp` ile kumaş maskesi, ön katman ve ten maskesinin kaynakla özdeşliği doğrulandı.

Uygulamanın çizicisiyle alınan `renkli-once-sonra.png`, mavi kumaşta düğmeleri gösterir. Düğme merkezleri yaklaşık (196,389), (192,416), (190,443), (190,469), (190,495).

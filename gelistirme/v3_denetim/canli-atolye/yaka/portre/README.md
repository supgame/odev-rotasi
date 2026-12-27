# Uçan Top, Salopet ve Çizgili Tişört · Portre

26 Aralık 2026. Normal avatar ve dükkân katmanlarındaki yaka uçları düzeltildi. Salopetin göğüs dikişleri ve çizgili tişörtün yatay şeritleri iki bozuk sütundan geçirilerek yeniden birleştirildi.

[İlk ImageGen çizimleri](ilk-cizimler.jpg) düzgün. Eski hazırlayıcı, kaynak alfasından her sütunun ilk dolu satırını alıp taban tişörte uyması için sütun bazında dikey kaydırıyor. Kaydırmayı yaka dışındaki kumaşta da uyguladığından aynı iki sütunda yaka, dikiş ve şeritler birden kırılıyor. Kaynak ve işlem sırası [faz3_katmanlari_hazirla.py](../../../../avatar_uretim/faz3_katmanlari_hazirla.py) dosyasındaki fabric() ve fit_garment() işlevlerinde görülebilir.

## Tek komutla üretim ve denetim

Proje kökünde, ImageMagick ve yüklü Node bağımlılıklarıyla çalıştır. Çıktı dizini yeni olmalı, üst dizin önceden bulunmalı.

```sh
UYUM_AUDIT_MEMORY=1 node gelistirme/v3_denetim/canli-atolye/yaka/portre/uret.mjs .check/portre-yaka-yeni
```

Komut football.webp, football_mask.webp, overalls.webp ve striped_tee.webp dosyalarını üretir. asil/ içindeki dört dosya düzenlemeden önceki WebP'lerin bayt yedekleridir. imagegen/ altındaki üç PNG, aynı kıyafetin 430×240+41+272 kırpımından ayrı ayrı yapılan yerleşik ImageGen düzenlemeleridir. [İstem kaydı](istemler.txt) ve [kaynak özetleri](SHA256SUMS) burada bulunur.

- ImageGen, formada yaka ve iki yanındaki dar kumaşı, salopette yaka ve önlük dikişlerini, tişörtte yaka ve gövde şeritlerini yeniden çizdi.
- Betik resmi tek oranla küçültür ve kaynak kırpımına oturtur. Yumuşak birleştirme maskeleri yalnız bu alanları açar. Yaka ağzındaki nötr fon ayrılır. Altındaki tenin kenarı doldurmadığı yerde kumaşın özgün alfası korunur. Kol ağızları, dış omuzlar ve etek ile formadaki beyaz bantlar piksel karşılaştırmasında eşittir.
- Salopetin kol ağzındaki mevcut gri dikiş birleştirme alanı dışında. Ürün alfasında yaka dışında fark 0. Çizgili tişörtün iki onarım bölgesindeki en büyük tek sütunlu şerit sıçraması 4 pikselden 1 piksele indi.
- 72 portre kontrolü, altı yüz biçimi, iki ten rengi, üç kıyafet ve 260/512 px kompozisyonu kapsar. Denetlenen yaka çevresinde özgün çizimde opak olan piksellerde yeni açıklık 0. 36 girdi kontrolü normal katman ile ayrı poz katmanlarının seçimini doğrular.

[Ürün önce/sonra](urun-once-sonra.png) · [Üretim çizicisiyle 260 px portre](portre-once-sonra.png) · [Poz kaynak karşılaştırması](poz-kaynaklari.png) · [Girdi listesi](poz-girdileri.tsv)

## Hangi sahne hangi girdiyi kullanıyor?

Dükkân, portre ve durgun arkadaş sahnesi normal clothes/ katmanını kullanır. Güncel Kucak ve Avucumda pose/v2/, kollu Temas ve Uzanma pose/reach/, Elimde held/, dört gol sevinci ise goal/ altından kendi gövdesini seçer. Elimde Uçan Top, held/tailored/football-body-v1.webp dosyasını seçer. Eski Kucak geri dönüşü devreye girerse normal giysi katmanını kullanabilir.

Çizgili tişörtün iki Uzanma gövdesinde ve Yamal/Yıldız gol çizimlerinde de çentikler görülüyor. Futbolun Kucak, Avucumda ve bazı gol yakalarında benzer izler var. Bu dosyalar ayrı düzenleme gerektirir. Buradaki dosyalar normal katmana aittir.

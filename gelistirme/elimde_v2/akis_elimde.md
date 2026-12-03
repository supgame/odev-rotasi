# Elimde v2 · 3 Aralık 2026

İki el önde pozu tek ImageGen gövdesinden üretildi. Görselde omuz, üst kol, dirsek, bilek ve parmak aynı siluette. Tişörtte çizilmiş kol olduğu gibi duruyor. Diğer kıyafetlerde `uyarla.py` yardımcıları gövde, desen, renk maskesi ve konturu taşır. Uzun kollarda kaynak dokusu omuzdan bükülen dirseğe ve bileğe kadar örneklenir. Çokgenler kaynak çizimdeki iki elin sınırını işaretler. Ten ve kıyafet rengi ayrı maskelerden uygulanır.

Beş eşyanın temiz boyamalı çizimleri aynı 512 px tuvalde iki ele kaydedildi. Öndeki parmaklar gövdeden alınan bir katmanda durur. Duran sahnede topun, kitabın, arabanın, demetin ve makaranın opak alanları her iki elin ön katmanıyla örtüşür. Uçurtmanın ipi makaradan hava çizimine uzanır. Hareketi azaltma tercihi eşya ve hayvanın hareketli karelerini durdurur.

Yanımda sahnesinde 13 hayvan çocuğa dönük. Dokuz tür mevcut bağımsız tepki karelerini kullanır. Panda, kapibara ve aslanın kucak çizimindeki tepki katmanları aynı kare düzeninde birleştirildi. Civcivin yan görünümü çevrildi ve dokunma tepkisi kendi çiziminde oynatılır. Kucak ve omuz seçiminde eşya gizlidir.

Ham çizimler ve istemler saklandı. Gövde için bir deneme ve beş eşya için altı üretim kullanıldı. Uçurtmanın hava çizimi ve makarası ayrı üretildi. [Ham PNG’ler](kontrol/imagegen_ham/) · [İstemler](../avatar_uretim/NOTLAR.md#elimde-v2-3-ara)

Paftaları yeniden üretmek için NumPy, SciPy ve Pillow bulunan Python ortamında sırasıyla `python -B gelistirme/elimde_v2/uret.py` ve `python -B gelistirme/elimde_v2/kontrol.py` çalıştırılır. `kontrol.py`, Vite SSR üzerinden uygulamanın sahne katmanlarını alır ve Pillow ile birleştirir. Karşılaştırmanın sol sütunu `1e68c51` içindeki kaynaklar ve katman sırasını kullanır.

- [Beş eşya, eski ve yeni](kontrol/hepsi_eski-yeni.png)
- [Top · kıyafet](kontrol/football_14-kiyafet.png) · [ten ve saç](kontrol/football_ten-sac.png)
- [Kitap · kıyafet](kontrol/book_14-kiyafet.png) · [ten ve saç](kontrol/book_ten-sac.png)
- [Araba · kıyafet](kontrol/toycar_14-kiyafet.png) · [ten ve saç](kontrol/toycar_ten-sac.png)
- [Demet · kıyafet](kontrol/flower_14-kiyafet.png) · [ten ve saç](kontrol/flower_ten-sac.png)
- [Uçurtma · kıyafet](kontrol/kite_14-kiyafet.png) · [ten ve saç](kontrol/kite_ten-sac.png)
- [Top ile 13 hayvan](kontrol/hayvan_13-tur.png)

## Doğrulama

Üretim paftalarında 70 eşya-kıyafet, 75 ten-saç ve 13 hayvan sahnesi görsel olarak tarandı. Eşya ile iki el katmanının örtüşmesi her eşya için alfa maskesinden ölçüldü. Vite SSR'da 350 eşya-kıyafet-ten birleşimi, 65 varsayılan ve 65 açık Yanımda seçimi, kucak ve omuzda eşyanın gizlenmesi ve çerçevesiz görünüm doğrulandı. Elde eşya bulunmayan 1.456 sahnenin çocuk ve hayvan katman kayıtları `1e68c51` ile birebir eşleşti.

`npx --no-install tsc -b` ve `npm run build` geçti. Bağımlılık bağlantısının paylaşılan TypeScript önbelleğine yazmamak için son kaynaklar geçici dizinde derlendi. Ölçülen en yüksek işlem belleği üretim derlemesinde yaklaşık 274 MiB oldu. Tarayıcı açılmadığı için dokunma animasyonlarının canlı zamanlaması ve hareket azaltma tercihi tarayıcıda izlenmedi.

## Düzeltme 1

Ölçüler 512 px kartta, alfa değeri 20’nin üzerindeki piksellerin sınırlayıcı kutusundan alındı. Eski sütun bir önceki Elimde v2 turunu gösterir.

| Eşya | Eski (px) | Yeni (px) |
| --- | ---: | ---: |
| Top | 102 × 102 | 142 × 142 |
| Açık kitap | 143 × 78 | 182 × 99 |
| Oyuncak araba | 136 × 74 | 154 × 85 |
| Demet | 119 × 133 | 152 × 170 |
| Uçurtma | 125 × 165 | 125 × 165 |
| Makara | 73 × 49 | 87 × 58 |

Topun çapı, tişört çiziminde göğüs hizasındaki yaklaşık 249 px genişliğin %57’si. Kitap iki elin dışına taşıyor ve demet göğüs hizasına yükseliyor. Beş eşyanın da 14 kıyafette iki elin ön katmanıyla örtüştüğü alfa maskelerinden doğrulandı. 13 hayvanın bakış yönü paftada kontrol edildi. Hepsi eşyanın bulunduğu sol tarafa dönük.

Araba, yerleşik ImageGen ile önceki çizim stil referansı alınarak tek üretimde yenilendi. Camları ve dört tekerleği olan kırmızı tahta araba üç çeyrek açıyla çizildi. 160 px sahnede uzaktaki tekerlekler küçük kalıyor.

> Use case: precise-object-edit. Produce exactly one isolated transparent hand-painted children's game sprite, a small RED PAINTED WOODEN TOY CAR, replacing the toy car in the reference. Reference is for dark warm brown outlines and warm lightly textured gouache shading. Change angle to a clear near-side/front three-quarter view with nose pointing right, separate blue-gray windshield and side window with bright highlight, short red hood with two small cream headlights, and FOUR dark wooden wheels with pale axle hubs. Make both near wheels very distinct and show portions of both far wheels under the raised chassis, using a slightly low viewpoint and enough perspective separation; recognizable automobile shape at 45 pixels wide. Silhouette much longer than tall, aspect ratio around 1.8:1. Soft hand-painted depth, subtle woodgrain through red lacquer, simple broad readable colors. Center with full uncropped wheels and roomy transparent margins. No scenery, no hand, no floor shadow, no labels, no text, no accessories. Genuine alpha background.

[Arabanın ham ImageGen çizimi](kontrol/imagegen_ham/toycar-2.png)

Paftalar aynı dosya adlarıyla yeniden üretildi. Beş eşya 160 px paftada görsel olarak incelendi ve her biri ilk bakışta ayırt edilebildi. `tsc -b --force`, `npm run build` ve 350 eşya-kıyafet-ten birleşimini kapsayan SSR kontrolü geçti. [160 px telefon paftası](kontrol/telefon_160px.png)

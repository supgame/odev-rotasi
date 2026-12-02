# Akış B · Birleşik avatar denetimi

Uçurtmanın tutuşunda el ve isteğe bağlı manşet artık adlarıyla ayrılıyor. Denetim, P’nin manşetsiz uçurtmasında eli ve ip makarasını ölçüyor. Uygulamanın çizdiği sıra korundu. Kucak ve avuçta eller hayvanı tuttuğunda `Elimde` eşyasının gizlenmesi bulgu üretmiyor.

Denetim, sahnenin CSS `clip-path` kırpmasını da uyguluyor. Tahta araba için P’nin alt panel kırpması kullanılıyor. Kitap ve çiçeğin hayvanlı sahne manşetleri de aynı sınırda kırpılıyor. Kaynak alfa maskelerinin 256 px’lik geometri hesabında panel dışında kalan manşet pikselleri tahta arabada 35→0, kitapta 69→0, çiçekte 25→0. Bu hesapta en yakın kaynak pikseli kullanıldı. Tarayıcıdaki kenar yumuşatma ve katman örtüşmeleri tam taramada ölçülecek.

Baş denetiminde ten yaması ve açıklık yalnız şapkasız karşılaştırmada ten bulunmayan piksellerden hesaplanıyor. Gözlük iki çizimde de aynı kalıyor. Yatay dikiş denetimi şapkasız tabanın saç parçalarına aynı dikey sıkıştırmayı uyguluyor. Kesim maskesi tabana aktarılmıyor. `tepe`, saçın üstüne oturan taçta uygulanmıyor. Başı saran şapkalarda hacimli saç için şapkanın orta %60’ı ölçülüyor.

## Önce ve sonra sayıları

Önce sütunları [birleşik taramadaki](../birlesik/denetim/) kayıtlı JSON’lardan. Bir hücre birden çok sınıfta sayılabilir. G4 ile G4s arasında aynı birleşimler bulunur. Sonra sütunu için Chrome ilk gruptan önce durdu.

| Grup | Önce taranan | Önce bulgulu | Önce seçili sınıflar | Sonra |
|---|---:|---:|---|---|
| G0 | 11 | 4 | 2 dikiş, 2 tepe | Ölçülemedi |
| G1 | 434 | 75 | 29 ten yaması, 41 dikiş, 11 tepe, 2 kafa açıklığı | Ölçülemedi |
| G1s | 504 | 129 | 65 ten yaması, 45 dikiş, 15 tepe, 10 kafa açıklığı | Ölçülemedi |
| G2 | 1.344 | 218 | 74 ten yaması, 104 dikiş, 48 tepe, 16 kafa açıklığı | Ölçülemedi |
| G3 | 2.352 | 674 | 588 kopuk manşet, 420 çıplak kol, 224 hayvan katmanı | Ölçülemedi |
| G4 | 840 | 700 | 98 çökme, 252 çerçeve dışı, 350 gizli eşya | Ölçülemedi |
| G4s | 840 | 720 | 98 çökme, 252 çerçeve dışı, 350 gizli eşya | Ölçülemedi |
| G4a | 465 | 377 | 88 çökme, 264 çerçeve dışı, 25 gizli eşya | Ölçülemedi |
| G5 | 3.024 | 708 | 363 ten yaması, 234 dikiş, 108 tepe, 57 kafa açıklığı | Ölçülemedi |
| G6 | 432 | 0 | — | Ölçülemedi |
| G7, G8 | Kayıt yok | — | — | Ölçülemedi |

G4, G4s ve G4a’daki 284 hata satırının tamamı manşetsiz uçurtma. Node’da kayıtlı 2.145 satırın sahne seçimi ve tutuş katmanları kontrol edildi. 284 uçurtmada makara ve el tanımlı, 725 kucak/avuç örneğinde `Elimde` gizli, 1.136 manşetli tutuşta parça sırası doğru. Temas köpeğinin katman sırası ve `inset()` kırpmasının köşe/kenar noktaları da geçti. Bu kontrol canvas’ı ve DOM yerleşimini çalıştırmaz.

`cerceve-disi` uyarıları G4 ve G4s’te eşya başına 84’er, G4a’da 88’er kitap, çiçek ve tahta araba birleşiminde. Tahta arabada denetim mevcut CSS kırpmasını atlıyordu. Kitap ve çiçeğin önceki CSS’inde bu ek kırpma yoktu.

G3’te 588, 420 ve 224 bulgunun tamamı temas-kedi/köpek/tavşanda. Her sahnede 196 kopuk manşet ve 140 çıplak kol var. Katman bulguları sırasıyla 83, 70, 71 ve tamamı saçın örtülmesine ait. Üç sahne aynı kısa manşet ve çıplak önkol geometrisini kıyafetler boyunca yeniden kullanıyor. Temas kolu açık. Omuz ve bilek bağlantısı için bu tek kollu poza uygun maske ve katman yerleşimi gerekiyor. Mevcut kucak ve avuç çizimleri bu geometriyi karşılamıyor.

## Görsel kanıt ve doğrulama

Mevcut H ve P ekranlarından aşağıdaki örnekleri açıp inceledim. Bunlar H/P kayıtlarıdır. Akış B için yeni çekim, baş sınıfı başına beş telefon örneği ve etkilenen eksenlerin tam göz taraması tamamlanamadı.

| Kural | Kayıtlı önce | Kayıtlı sonra | Gözlem |
|---|---|---|---|
| Taç ve kafa açıklığı | [H önce](../telefon/H/once/kurallar/B_tac.png) | [H sonra](../telefon/H/sonra/kurallar/B_tac.png) | Yana ayrık saç taç aralarından görünüyor. |
| Kep ve başörtüsü | [H önce](../telefon/G1/BOZUK_basortusu_kep_kucakv2.png) | [H sonra](../telefon/H/sonra/kurallar/E_basortusu_kep.png) | Örtü siperlik altında kesintisiz devam ediyor. |
| Kep ve afro dikişi | [H öncesi referans](../telefon/G2G5G6G7/G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg) | [H sonra](../telefon/H/sonra/kurallar/G2_2_afro_kep.png) | Kep kenarlarında doğal afro kıvrımları var. Yatay dikiş görülmüyor. |
| Tahta araba ve panel | [P önce](../telefon/P/g4/once/yan-normal_knight_toycar.png) | [P sonra](../telefon/P/g4/yan-normal_knight_toycar.png) | P sonrasında manşet panel dibinde bitiyor. |
| Temas kolu | [G3 köpek örnekleri](../telefon/G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg) | — | Köpeğin patisine uzanan önkol ve saçın önüne gelen manşet, kayıtlı örneklerde görülüyor. |

Uçurtma çökmesi, `gizli` uyarısı ve baş ölçümü denetim kodunda değişti. Kitap ve çiçeğin yeni kırpması ile bu ölçümlerin önce/sonra ekranları bekliyor.

- `npx tsc --noEmit`, uygulama ve Node TypeScript kontrolleri, `git diff --check` ve istenen Vite üretim derlemesi geçti. Vite, `runner` için kullanımdan kaldırma bildirimi verdi.
- `localhost:5214` bağlantısı ortamda engellendi. `grup_denetle.sh ALL` başsız Chrome’un `setsockopt: Operation not permitted` hatasıyla durdu. `denetim2/` dizini boş. Önceki tarama kayıtlarına dokunulmadı.
- A’nın `kanit_A.mjs` betiği alt Node sürecini başlatırken `EPERM` verdi. 96/96 yeniden doğrulanamadı. Etiketler eski kusurlu çizimleri hedefliyor. Algılama regresyonunu ölçmek için güncel denetim kuralları, aynı eski kusurlu çizimler üzerinde çalıştırılmalı.

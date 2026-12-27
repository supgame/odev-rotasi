# Hareketli Dükkân ve satranç · 26–27 Aralık 2026

Son karar 27 Aralık. Ayrı Atölye kaldırıldı. Hareketli ürünler doğrudan Dükkân raflarında. Öğretmen, dükkân ve yazılım kontrolleri geçince yazılımın yayımlanmasını istedi. Daha önce durdurulan tam kombin taraması bu yayın için istenmedi. Aşağıdaki eski Atölye notları geliştirme geçmişidir.

Başlangıç sürümü a072ced. Yazılım çalışması ayrı çalışma ağacında. Ürünler, edinimler, kimlikler, yıldızlar, Mangala kuralları, atamalar ve ödev yanıtları korunur. Gerçek öğrenciyle test yok.

## Hedefler ve aşamalar

- [x] Güncel kaydı, yayın yetkisini ve önceki düzenlemeleri karşılaştır. Çakışmayan görevleri ayır.
- [x] Satranç. Dokunarak, sürükleyerek ve klavye ile gerçek maç, renk seçimi, seviye, aynı cihazda iki kişi, taşları tanıma, bağımsız denemeler, ipucu, geri alma, kayıt ve devam. Ödevden bağımsız ve ücretsiz.
- [x] Dükkân ve Köşem. Hareketli şapkalar, her pozun kendi çiziminde hareketli kumaş, 20 sahne, özgün çizimler ve kolay kombin denemesi. Mevcut alışveriş, deneme ve Tak adımları korunur. Ekran dışı ve azaltılmış harekette sakin görüntü.
- [ ] Gerçek ürün, ayna, profil ve öğrenci boyutlarında sahne, poz, ten, saç ve etkin malzeme paftaları. Etkilenen şekilleri kayıpsız karşılaştır. Öğrenciye ait veri olmadan gözden geçir.
- [x] Öğrenci akışlarında telefon, yarım ekran ve masaüstü denetimi. Bağımsız ilk taslak, değişen alanlar ve bütünleşik sürüm incelemeleri, düzeltilen örnekleri yeniden deneme.
- [x] Güncel ana daldaki eşzamanlı çalışmaları koru. Regresyon, lint ve üretim derlemesi. Kalıcı yazılım yetkisi kapsamında yalnız doğrulanmış sonucu yayına hazırla. Canlı dosya kontrolü ve sürüm numarası proje devir kaydında tutulur.

## Kararlar

Satranç kendi yüklenen oyun paketini ve yerel kuralları kullanır. Alıştırma ve maçlar sunucu, yıldız, sosyal davet ve ödev kaydı yazmaz. Öğretmen denemesi gerçek öğrenci yerel kayıtlarını kullanmaz. Şekil ve pozların kaynağı mevcut her duruş için ayrı üretilmiş çizimlerdir. Renklendirme veya baskı çocuğun eline, saçına ve hayvanına taşmaz. Arka planlarda hareketli ögeler resmin üstünde, çocuğun arkasındadır.

## İlk bütünleştirme

- [x] Üç rakip, aynı cihazda iki kişi, taş rehberi, günlük görev ve 18 satranç alıştırması. İlk teknik sınamalar, işlev ve ders incelemeleri tamamlandı. Düzeltmelerin bağımsız tekrarı bekleniyor.
- [x] 60 şapka çeşidi, 18 hareketli kıyafet, 20 arka plan, 20 hazır kombin ve 6 yerel favori için ilk sürüm. Telefon yerleşimi ve hareket düğmeleri ikinci değerlendirme için yenilendi.
- [x] İlk dükkân ve poz paftalarında küçük veya boyna taşan baskılar için kumaş uzaklık alanı ve yakın nesne maskesi kullanıldı. Her giysi kendi poz çiziminde kaldı.
- [x] Görsel gözlemde eski Elimde görsellerinde de bulunan üç yaka açıklığı ayrı çizimlerle düzeltildi. Kucak, temas ve çerçevede baskı yerleri yeniden incelendi.
- [ ] Gerçek katalogdaki etkileşimler ve aynı pikselde birleşen bölgeler için tam tarama. Pilot sonuçlar tam kapsam sayılmayacak.

## Bütünleşik ikinci tur · 26 Aralık

- [x] Yalnız yazılım. Güncel eae9de8 üstüne alındı. Diğer çalışma ağacı ve sınıf kayıtları korunuyor.
- [x] Çocuk ekranlarında hareket varsayılan açık. Durdurma veya başlatma düğmesi yok. Sakin sistem tercihinde büyük gövde hareketleri azalır, dekorlar otomatik oynar.
- [x] Üç Elimde yakası, alçak uzanma tişörtü ve çerçeve sınırında kesilen topuz düzeltildi. Kontrollü görüntülerde öncekilerle karşılaştırıldı. Üretim kaydı temas/ dizininde.
- [x] Aynada deneme, 20 kombin, altı yerel favori, eksik katalog ve sıfır yıldız akışı. Telefon, yarım ekran ve bilgisayarda deneme hesapları kullanıldı.
- [x] Satrançta son geçerli maçı koruma, başka sekmede değişen maçın son hamlesini gösterme, bozuk kayıtta yeniden deneme. Yeni kayıt işlev incelemesinde 40 kayıt, 22 oturum ve 3 ek yarış senaryosu geçti. Oyun telefonu ve klavye akışı tekrar denendi.
- [x] Gerçek boyda 24 pafta ve 15 saniyelik sessiz hareket kaydı alındı. Son değişikliklerden etkilenen paftalar yenilenecek.
- [x] Bağımsız incelemede 07/16 bileği, 25 ve 26'da ip ve kâğıt uçak, kareli zeminde okunmayan karınca görüldü. Düzeltmelerin 69 görünümü akşam yeniden incelendi.
- [ ] Piksel denetimi için 1024 seçimli ilk pilotta 2744 dal ve 764 eşsiz kesit birebir doğrulandı. Artık önce ve sonraki renklerle birlikte çevrenin tamamı da karşılaştırılıyor. Tam katalogda maliyet ve ayrı görsel inceleme devam ediyor. Pilotlar onay sayılmıyor.
- [ ] Son teknik ve kullanıcı deneyimi incelemeleri, yazılım kontrolleri, yayın ve canlı karşılaştırma.

## 26 Aralık akşamı yapılan düzeltmeler

- [x] Bilek, ip, uçak ve zemin için 69 yeni görüntü bağımsız denetimden geçti. Eşofmanın iki ayrı uzanma çiziminde baskı sürgünün altına alındı. Yenilenen 13 görünüm ve 1 karşılaştırma örneği geçti.
- [x] Taş rehberinde dört piyon denemesi ayrı geri bildirim veriyor. İşçi çalışmadığında pat, tehdit edemeyen açmazdaki at ve üçüncü tekrar için yeni sınamalar eklendi. İşçi ile yerel yedek aynı tekrar bilgisini kullanıyor. 375 px tarayıcıda geç yazım, başarısız kayıt, yeniden deneme, kulübe dönme ve devam sınandı.
- [x] Önceki piksel denemesinde bir saçın tüm 2.623.244 seçimi tarandı. Bu çıktı hataları bulmak için kullanıldı. Eski bir sürüme ait olduğundan kabul kapsamına taşınmadı.
- [x] Yeni yüz tepkisi, ayrı bakış yüksekliği, birlikte ve ayrı oynayan flaş ve hayvan kareleri kontrol edildi. 1.440 seçim ve 1.260 gülümseme, 10.224 dal, 17.892 tam sahne karşılaştırması. Çok düşük örtücülükte sıfıra yuvarlanabilen kenar için birim testi eklendi.
- [x] Gol pozlarında üst omuz ve olası yama uçları 100 görünümde kontrol edildi. Sekiz alt kol ağzı ve diğer forma görünümleri 45 hücrede tekrar incelendi.
- [ ] Son sürümle tüm geçerli seçimler, her farklı gerçek piksel alanı için pafta ve bağımsız değerlendirme. Makine çıktıları ve önceki denemeler kendiliğinden kabul anlamına gelmiyor.

## 27 Aralık · Gecenin ilk kontrolleri

- [x] Çapraz kollarda kapüşon bağcığı ve yaka yanına gelen roket, pusula ve gezegen için gövdenin altındaki açık kumaş kullanıldı. Ralli giysisindeki küçük bayrağın sarı rozeti belirginleştirildi. 18 desen × 23 saç için 414 görünüm ve yenilenen rozetin 23 saçtaki karşılığı kontrol edildi.
- [x] Hazırlanan resmin yerinde kısa süreli gülümseyen yıldız var. 36, 56, 96, 160 ve 260 pikselde, beş zeminde kontrol edildi. Kıyafet, ürün, saç ve pozların etkilenen 18 paftası tekrar çekildi. [Albümde](paftalar/index.html) 25 pafta, 658 görünüm, satranç ve 15 saniyelik kayıt var.
- [x] Son çiziciyle deneme taraması 1.074 seçim, 600 gülümseme ve 5.412 dal üretti. Doğrudan resimle 12.328 karşılaştırma geçti. Üç parçadaki 873 farklı birleşim dokuz paftaya yazılıp yeniden doğrulandı. Bu ölçüm tam kataloğun yerine geçmez.
- [x] Hatalı sıfır kimliği, artık bulunmayan birleştirme özeti ve eksik SQLite dosyası son raporu durduruyor. Kaynak değişimi ve hatalı kanal dahil yedi denetim testi geçti. Bulgu sonrası yeni teknik inceleyici sonucu tekrarladı.
- [ ] Son sürümün 851 parçası için bağımsız kontrol çizelgesi [bolge-kontrolleri.tsv](bolge-kontrolleri.tsv) içinde tutuluyor. Önceki denemelerin kabul satırları yeni sürüme aktarılmadı.

## 27 Aralık · Hareket ve geçiş

- [x] Hareket, ilk açılışta ve kaydedilmiş kombinlerde kendiliğinden çalışıyor. Ekranda başlatma ve durdurma düğmesi yok. Sistem az hareket istediğinde geniş sıçramalar sönüyor. Başlangıç ve yirmi kombin, iki profilde hem kendiliğinden hem dokunarak denendi.
- [x] Yanımda pozunda sol üstte kesilen saç için çerçeve düzeltildi. 32 görünüm ile kitap ve top arasında 14 gecikmeli geçiş ayrı incelendi. Kombin değişiminden sonra önceki dokunma tekrar oynatılmıyor.
- [x] Arı, at ve uçakta iç içe çalışan hareketlerin gömlek kenarına uzaklığı kontrol edildi. İki tarayıcı boyutunda 6.872 an, 16 motifin 18.049 durumu ve uçağın 7.452 görünümü sınandı. Tişört ve formaların kol ağzında iki yeni karşılaştırma paftası incelendi.
- [x] Favorilerde gecikme sürerken farklı kombine geçme, kapatma ve yeniden açma sınandı. Geç gelen kayıt yalnız kendi kombinini güncelliyor. Kilit gecikmesinde kısa durum yazısı var. Dolap ve satrançta kayıt hatası, yeniden deneme, klavye ve odak akışları kontrol edildi.
- [x] Son sürüm kimliği 4409a910 ile başlayan denemede 1.074 seçim, 600 gülümseme, 5.412 dal ve 12.328 tam karşılaştırma geçti. 648 ayrı kesit yedi paftada kaynaklarına bağlandı.
- [x] Bakış ve işaret eli maskesi ürünle tekrar karşılaştırıldı. İki farklı yükleme sırasında 428 işaret eli pikseli ten seçimiyle değişti.

## 27 Aralık · Kalıcı poz düzeltmeleri ve yeni tarama

- [x] Çapraz kolun başparmakları, portre, alçak ve yüksek uzanma, kucak, avuç ve gol yakaları bağımsız üretildi. [Kayıt ve kaynaklar](yaka/) pozlara göre ayrıldı. Beş set kaynaktan yeniden üretildi ve uygulamadaki WebP dosyalarıyla birebir karşılaştırıldı. İlk iki bağımsız incelemede 42 ve 93 hücre geçti. Kol ve renk maskeleri ayrı incelendi.
- [x] Son çizici `4409a910`, 1.586 dosyalık kaynak `c03d591d`. 1.074 seçim, 600 gülümseme ve 5.412 dal için 12.328 kontrol doğrulandı. Yedi kayıpsız paftadaki 648 görünüm asıl katalogdaki numarasıyla eşleşti. Taşma, tümüyle örtülen motif veya ayrı kalan pervane yok. Deneme paftaları son incelemede sayılmıyor.
- [x] `tam-yaka-27` taramasına 00.04 UTC'de başlandı. Tablonun ilk satırı yeni planın özetine bağlı. Önceki çalışmalara ait satırlar aktarılmadı. Her paftanın kaynağı ve koordinatları, sorgulanan hücrenin birleşik kimliği ve eşzamanlı kayıt sınandı. Sekiz test ve beş ayrı süreç denemesi geçti.
- [x] Geliştirici denetiminde aynalı arkadaş ve eğik eşyaların köşeleri, ip katmanları, ters saç maskesi ve iç içe öncelik grupları karşılaştırıldı. Yüzü kapatan gerçek arkadaş katmanına eklenen 100 piksel ile sahipsiz 100 piksel, iki yükleme sırasında sırasıyla +100 ve +0 olarak okundu.
- [x] Atölyede 20 sahneye özgü iki yan figür, iki hareket tercihi ve 320, 375, 390, 721, 900, 1390 piksel genişlikte denendi. Etkinlik tekrarlanınca tek gösteri kalıyor. Renk veya kombin değiştirilince önceki gösteri kalkıyor. Dar kenarda uçurtma, balık, yunus ve satranç taşı ayrıca ele alındı.
- [x] Son 25 pafta ve ek hareketli kareler bağımsız incelendi. Bu aşamadaki 567 test geçti. Yeni kesitlerin ve son ek testlerin kabulü aşağıdaki bütünleşik sürümde ayrı izleniyor.

## 27 Aralık · Hareket süresince kadraj ve okunurluk

- [x] 09 ve 11 numaralı öğrenci paftalarında Papatya Arısı alt kenarda kesildi. `tam-yaka-27` durduruldu. Bu sürümün satırları, ara sonuçları ve görsel onayları son taramaya taşınmadı.
- [x] Düz elbisenin zorunlu alt konumu kaldırıldı. Tekli portredeki elips, Elimde pozundaki ek kavis ve arkadaşlı kartın altı ayrı ayrı hesaba girdi. Ürün kartındaki kesim korunuyor. Şekil ve kesit anahtarları yeni kadrajı içeriyor.
- [x] Uzun saç forma harflerini doğal olarak örtebiliyor. Büyük aynada numara ve isimle birlikte takım ve sezonu göster. Forma, saç önceliği ve katalog kimliği korunuyor.
- [x] Sıçrama, iniş ve kaplana yaslanma sırasında dış çerçeveyi de hesaba kat. Kumaş, ön katman ve çerçevenin kapattığı pikselleri ayır. 18 nakış, 23 saç ve 128, 160, 260, 320 px için 223.603 ölçümde kadrajdan kayıp yok. Arının 33,6 saniyelik ortak döngüsü 130 anda ayrıca sınandı. Kâğıt uçak ile yaka arası 7.452 karede en az 2,77 px.
- [x] Öğrenci boyundaki paftaları tekrar oluştur. Ek iki karede 306 giysi ve forma hücresini, dört karede 240 saç ve şapka hücresini bağımsız incelet. 09–11'de 213 görünüm yeniden incelendi. Uzun forma adı dar ve yatay aynada da görünüyor.
- [x] Satranç rehberinde odak sırasını tahtayla uyumlu yap. Gerçek başlangıç piyonu d2'de seçili. At d4'te, Enter ve boşlukla oynanabiliyor. 82 test, erişilebilirlik ve ekran incelemesi geçti.
- [ ] Son sürümde 851 giysi ve saç işinin piksel kayıtlarıyla her farklı birleşimin bağımsız görsel kaydını tamamla. Önceki sürümden onay aktarma.
- [x] Atölyedeki 20 çift küçük çizimin ekrandan ve portre çerçevesinden payını ölç, gerçek boyda bağımsız tanıma ve kullanılabilirlik incelemesini yenile.

## 27 Aralık · Dokunma, raf ve albüm

- [x] Pervane, uçurtma, yelken, kartal, martı, kurdele ve çöl ayak izleri gerçek boyda incelendi. Kartal ve martı ayrımını iki bağımsız kör tanıma turunda dene. Kar ve baloncuğun dış çizgilerini koyulaştır. Son dört paftada 80 görünüm geçti.
- [x] `scripts/atolye-cerceve.html?genis` ile 48 ölçü ve 20 arka planda portre maskesi ve sahne sınırlarını ölç. 228.480 normal ve 1.920 düşük hareket ölçümünde görünür figür kaybı yok. Parıltı, gölge ve düşük örtücülükteki uç pikseller ayrı tutuldu.
- [x] 45 düşük örtücülük sonucunu 10 gerçek kombin ve 4 boyutta incelet. Kitap, tekne, çiçek ve civciv göğüsteki kumaşı örtüyor. El, eşya ve çerçeveye renk taşması görülmedi.
- [x] Dolap dolu, eksik, boş veya gecikmişken yanlış ürünü takmayı ve satın almayı engelle. Yeniden denemede odak ve altı yerel favori korundu. 29 test, geciktirilmiş kilit ve 29 ekran görüntüsü denetlendi.
- [x] [Albüm](paftalar/index.html) 26 pafta ve 678 görünüm içeriyor. `scripts/canli-pafta.html?view=show&part=1` ve `part=2` gerçek 260 px dokunma karelerini gösterir. [Atölye](paftalar/atolye.mp4) 24 saniye, [satranç](paftalar/satranc.mp4) 30 saniye. İki telefon kaydı da 390 × 844 ve saniyede 30 kare.

## 27 Aralık · Masa başında mat

- [x] Dengeli rakip tek şah karşısında kale ve vezirle döngüye giriyordu. İki bitirişi geriye doğru hesapla. `node scripts/satranc-mat-tablosu.mjs --check` 163.840 indeksin üretilen dosyayla aynı olduğunu doğruluyor. Sıkıştırılmış veri yaklaşık 39 kB. İşçi her hamlede tabloyu yeniden yüklemez.
- [x] `node scripts/satranc-mat-karsilastir.mjs` ile chess.js kullanarak 1.048.576 konum, 767.564 yasal durum, 9.360.880 yasal geçiş, 580 mat, 940 pat ve 44.352 ağır taş alışını karşılaştır. Sekiz simetride 131.584 temsilci doğrulandı.
- [x] İki renk ve iki uç seçimde en uzun savunmaya karşı örnek konumları 25 ve 15 yarım hamlede bitir. Şahı f6'ya götürerek matı hazırlama, üçüncü tekrar, matla biten 100. yarım hamle ve rok hakkı dahil dokuz yeni test geçti.
- [x] Üçüncü tekrar ve 50 hamle sınırı yaklaşınca kalan yasal seçimleri geçmişle birlikte değerlendir. `node --test scripts/satranc-mat-gecmis-test.mjs` ile 1.136.016 durum ve tekrar örneği doğrulandı. Son hamledeki mat beraberlikten önce gelir. Motor ve ipuçlarının bağımsız incelemeleri geçti.
- [x] Görev yoluna vezir ve kale için ikişer kısa maç ekle. Başlangıçları ve doğru ilk hamlelerin ardından bütün savunmaları ayrı mat aramasıyla doğrula. Dört başlangıçtan telefon boyutunda mat yapıldı. Geçmiş, geri al, yeniden başla, mat, beraberlik ve hedefi aşma ile kayıtlı maça dönüş bağımsız işlev denetiminden geçti.
- [x] Günün hamlesini İstanbul gününe göre seç. Altıncı başlangıç rozeti günlükte alındıysa o gün aynı görev kalıyor. Görev yolunda kazanılan altıncı rozet ileri bölümü açıyor. Yılbaşı, sekme yarışı ve bekleme sırasında vazgeçme tekrar denendi.
- [x] 375 × 812 ekranda kale alıştırmasının ilk seçiminde tahta 20,5 px kayıyordu. Başlangıç, seçim, yanıt, iki ipucu, geri alma ve yeniden başlatmada üst kenar 185,41 px. Yedi boyut ve yazı ayarında tekrarlanan uyarı, işaretli kare, klavye odağı ve 64 merkezin erişimi denetlendi. Ekran okuyucu konuşması ve fiziksel cihaz testi yapılmadı.
- [x] Son videoda taş rehberi, ilk piyon görevi, Fındık ile maç ve vezirle iki hamlede mat gerçek telefon genişliğindeki tarayıcıdan alındı. 900 kare, ses yok.
- [ ] Son derlemeden önce öğrenci akışlarını ve genel regresyonu tekrarla.

## 27 Aralık · Büyük yazıyla erişim

- [x] 320 × 568 px ve iki kat yazıda alt bilgi atölye gövdesini 0 px'e kadar sıkıştırıyordu. Sabit başlık altında deneme bilgisi ve düğmesi artık aynı akışta. Gövde 462 px. Uzun adlar satıra sığıyor. 280 px'te klavyeyle seçimden aynaya ulaşıldı.
- [x] Köşem ve büyük aynada 320 px altında 202 px, 320 px ve üstünde 260 px portre. Deneme ve favori değişmeden 319 → 320 geçişini iki React testiyle ve tarayıcıda doğrula.
- [x] Dört terfi taşının adı büyük yazıda birbirine giriyordu. Dar alanda iki satır, kısa ve yatay alanda dört sütun. 460 × 320 ve 568 × 320 dahil gerçek düğme merkezleri ve geri dönüş sınandı.
- [x] Atölyede tek kaydırma alanında oluşan altı yeni ölçüyle `scripts/atolye-cerceve.html?genis` taramasını yenile. 54 ölçü × 20 dekor için olağan harekette 257.040, azaltılmış harekette 2.160 figür ölçümü. İç ve dış sınır aşımı görülmedi.
- [x] Büyük yazılı dükkân kartları, altı favori, dar ekran başlıkları ve onaydan vazgeçme bağımsız incelendi. Ana sayfada sınıf hedefi, başarı listesi ve ödev düğmesi tek sütuna geçebiliyor. Alışverişte fiyat ve kalan yıldız onay penceresinin erişilebilir açıklamasında.

## 27 Aralık · Bölüm seçimi ve klavye

- [x] %200 yazıda denemeler uzadığında aynı satırdaki düğme bazen ekranın dışına çıkıyordu. İlk düzeltmede 1.300 ileri ve geri odak adımında düğme merkezi göründü. İlk 180 geçişte aynı etkin düğmenin yer değiştirdiği 32 durum kaldı. 375 × 812 ölçüsünde Görünüşüm 293 px kayıyordu.
- [x] Bölüm değişince yalnızca menünün kapattığı yeni rafı açığa çıkar. Görünen seçim yerinde kalıyor. Hayvan seç kısayolu kaldırılınca klavye Arkadaşım’dan devam ediyor. Geçiş sırasında renkleri soldurmak yerine gölge değişiyor. Seçili renk örneklerinde ve kaydırılan şeritlerde klavye odağı köşeli, koyu ve içeride.
- [x] Tak ve Çıkar düğmelerinin erişilebilir adına ürün eklendi. Uçurtma ile gol sevinci, ayrıca forma ve kucak pozu çakışmalarında beş gerçek tarayıcı denemesi yapıldı. Escape ve Vazgeç işlemleri mevcut parçaları ve 150 yıldızı korudu. Tak, Uçurtma odağı geri geldi. Altı odaklı React testi geçti.
- [x] 26 düzende 468 klavye geçişi, 442 sabit işaretçi seçimi ve 26 Hayvan seç kısayolu doğrulandı. 1.300 odak merkezinin ve odak halkalarının hiçbiri örtülmedi. 11 uzun liste denemesinde yeni rafın başı göründü. 57 ekran görüntüsü bağımsız incelendi.
- [x] Denemeyi geri alırken büyük ve küçük aynanın durumunu ve odağı koru. Deneme ve sahiplik başlıkları, Geri al ve Kapat sırası, seçime geri dönüş, koyu zemin üzerindeki klavye halkası ve baştaki onay düğmesinin payı yeniden incelendi. Son 37 görünüm ve 13 odak kaydı geçti.

## 27 Aralık · Atölyede ardışık seçimler

- [x] Yalnız komşu iki dekoru düşük öncelikle ve uygun cihazda sıradaki tekli portreyi boş zamanda hazırla. Hızla geçerken eski sırayı kes. Hazırlık, ekrandaki seçimi, arkadaşlı pozları ve asıl yükleme yolunu yönetmiyor. Görsel veya maske yüklemesinde hata olursa olağan çizim dosyayı tekrar isteyebilir.
- [x] İlk derlenmiş denemede aynı yerel tarayıcıda yarım ve bir saniye aralıkla iki tur altışar geçiş yaptık. Ön hazırlıkla 24 geçişin hiçbirinde bekleme yıldızı belgeye eklenmedi. Donanım bilgisini iki çekirdek gösteren karşılaştırmada 24 kez eklendi. Seçimden hazır durumu okuyan ilk animasyon karesine ortanca süreler 36,5 ve 43 ms, karşılaştırmada 80,5 ve 80 ms. Ekrana çizim süresi ve fiziksel cihaz performansı ölçülmedi. Ön hazırlıkla en uzunu 56 ms olan altı uzun görev de görüldü.
- [x] Ağ 4G'den 3G'ye geçince, tasarruf açılınca, sekme saklanınca veya pencere kapatılınca sıradaki dekor ve maskeler için yeni istek başlatma. Başlamış dosya istekleri asıl portreyle paylaşılır. Yedi gerçek Canvas denemesinde ek dosya istekleri, eşzamanlı çizim ve olağan hazırlık sınandı. İlgili 147 test ve tip denetimi geçti.
- [x] 375 × 812'de kombin değiştirince 17,7 px kayan okları ve 320 × 568'de iki kat yazıyla 35,2 px kayan portreyi sabitle. 20 farklı ölçü ve yazı boyunda 400 seçimde kayma veya yatay taşma görülmedi. Ürün ve kombin adları tam, açıklama ve parça listesi aşağıya genişleyebiliyor.
- [x] 535–720 px genişlik ve en çok 415 px yükseklikte portreyle dokunuşu yan yana göster. Yazı büyüdüğünde tek sütuna dön. 17 düzende 340 seçim, tepede ve kısmi kaydırmada 80 ok geçişi, altı favori, klavye, eksik katalog ve yeniden açma denetlendi. Yatay atölyenin 41 görünümü bağımsız görsel kontrolden geçti.
- [x] Kısa ekranda iki kat yazı ile deneme sırasında aynayı 88 pikselde sabitle. Ateş böcekleri ve uçan figürlerin solmadan önceki siluetlerini belirginleştir. 54 ölçü ve 20 arka planda 257.040 normal ve 2.160 azaltılmış hareket ölçümü, 14 odak konumu, çerçeve dışına taşma yok.

## 27 Aralık · Avucumda ve son tarama

- [x] `tam-ari-27` taraması 369 parça ve 26.204.380 geçerli seçimde durdu. Düğme ve desen yakın planında eski taban çizimlerinin alt bölümlerinde dikey uzama vardı. Önceki 85 bağımsız inceleme ve 1.292 pafta bu sürümle birleştirilmedi.
- [x] [Sekiz ayrı çizim](dugme/), dört giyside yerel kumaş maskesi, yelek, pijama ve ceket için ayrı düğme konturları. 32 eski katman arşivde. Ön katman, dış alfa, ten ve katalog kimlikleri korundu. Kot cepleri 36 piksel kısaldı. Krem gömlekten 312 piksellik ceket boyası temizlendi. 30 kumaş ve baskı hücresiyle [28 kişilik Avucumda paftası](paftalar/10-avucumda.jpg) onaylandı. Başörtülü 13. hücrede kitap alt sınıra yakın ve küçük, şekli korunuyor.
- [x] Arşivdeki iki pilot aracını ayrı klasöre yönlendir. Geçici kopyada doğrudan hayvan ve poz üretimi mevcut 243 dosyanın hiçbirini değiştirmedi. İki pozun 25'er giysisi, arkadaşlar ve etkileşimler korundu. Önceki uyarlama, yeniden çizilen sekiz gövdeyi ve iki formayı atlıyor.
- [x] 18 kumaşın hepsine Avucumda ve 23 saç eklenerek kadraj denetimi yeniden yapıldı. 128, 160, 260 ve 320 px boylarında 225.099 kare, bunun içinde 8.114 hareketli kare ve 414 ayrı avuç yerleşimi. Çerçeveden kayıp yok. Ön katman ve kumaşta eşik altında kalan 45 örnek ayrı tutuldu. Geniş desenler ayrıca 1.926 kez kontrol edildi.
- [x] `tam-dugme-27` sürümünde 28 parça ve 2.370.704 seçim tamamlandıktan sonra dokuzuncu incelemede ana nakışa değen sarı sap görüldü. İlk sekiz incelemenin 11.786 hücresi de önceki sürümde bırakıldı. Yeni konumlar hem gerçek kumaşı hem en büyük dönüşümde ana nakışla aradaki payı gözetiyor. Sığmayan yan süs çizilmiyor. Beyaz yakanın iki kanadı arasında tek pembe çiçek kaldı. 21 önce ve sonra çifti ile beş zamanda 60'ar görünüm bağımsız incelendi.
- [x] Avucumda ve kucak için yuvarlak çerçevenin alt sınırını dikkate al. Başörtülü ceketteki kitabı kolda daha geniş bir alana al. Önceki 7,4 piksellik işaret aynı boyda 25,9 piksel oldu. Dört boyutta civciv hareketinin 19, kitap sayfasının 24 ayrı anı, 18 giysi ve 23 saçta toplam 71.208 kare. Kadrajda boya kaybı yok. Bu denetimde her saç için bir ten ve şapka kullanılıyor.
- [x] Altı işlemci ve bellek düzenini aynı 84.668 seçimle karşılaştır. Tek işte 104,05 saniyeden 73,62 saniyeye inen ayarda 258.274 dalın kayıtları birebir aynı. Hız karşılaştırması ile tam taramanın planları ayrı.
- [x] `tam-cicek-27` 22 parça, 1.862.696 seçimde durdu. Önceki dört incelemenin 7.898 hücresi ayrı tutuldu. Kitap iki yaka biçiminde rozet olarak, kar tanesi kolda ve pusula geniş çizildi. Yirmi paftanın 565 görüntüsü yenilendi. İki hareket ucundaki 116 hücre de bağımsız incelemeden geçti. Cekette kitap 260 pikselde tanındı. Küçük görünümde ayrıntıların okunması zor olabiliyor.
- [x] Kıyafet seçicisinde kumaşın rengini ve 16 motifin hareketli yakın planını göster. Boydan desenli iki kıyafette bütün giysiyi koru. Yirmi simgeyi isimsiz tanıma, telefon, masaüstü ve büyük yazıda 32 görünüm incelendi. Aynı hareketi tekrar başlatan iki ayrı tetikleyici için 6.872'şer durum ölçüldü. Zamanlar aynı. İkisinde de sıfır taşma.
- [x] Son yerleşimlerde 18 giysi ve 23 saçın dört boyunda 226.999 kare, 9.770 hareketli kare, 414 avuç yerleşimi. Kadrajdan kayıp yok. Altmış durumda motifin bir kısmını doğal olarak kumaş sınırı ya da ön katman örttü. İki tam kumaşta ayrıca 1.926 ölçüm yapıldı. Kitap sayfası ve civcivin 71.208 tepkisi aynı çiziciyle yeniden sınandı.
- [ ] `tam-igne-27` 07.06 UTC'de başladı. 1.586 dosyanın özeti `7044be2c`, çizicinin özeti `18ada2c5`, planın özeti `fa897cec`. 60.334.612 geçerli seçim, 851 parça. [Çizelgeye](bolge-kontrolleri.tsv) yalnız bu plana ait bağımsız gözlemleri kaydet ve birleştirme sonrasında kaynaklara bağla.

## 27 Aralık · Öğretmenin inceleyebileceği kayıtlar

- [x] [Vitrin](paftalar/vitrin.mp4) gerçek dükkân bileşenlerinde 18 giysiyi, 60 şapkayı ve 20 dekoru gösteriyor. Her bölüm altı saniye. Tarayıcıda 98 kartın tamamında ve videoda hareket görüldü. Bazı berelerde küçük bir parıltı var. Kitap gibi ufak nakışların ayrıntısı için 16 yakın plan kullanıldı.
- [x] Tarayıcıdan alınan 900 karenin numarası kayıt çubuğundan okundu. Numaralı kaynaklarla ikinci kez üretilen dosya birebir aynı. 1280 × 1040, saniyede 30 kare. En büyük zaman farkı 0,000334 ms. Beş bölümde dörder an bağımsız görsel incelemeden geçti.
- [x] On ekran boyutunda albümün medya bağlantıları, odak ve genişliği doğrulandı. 26 sayfa ve üç kayıt açıldı. Son sayfadan ilkine geçiş ve geri dönüş çalışıyor. [Dik ekran](paftalar/satranc-telefon.jpg) ve [yatay ekran](paftalar/satranc.jpg) için fotoğraflar açık sayfada yön değişince güncelleniyor. 844 × 390 ekranda dokunulduğunda fotoğraf 619 × 390'dan 1366 × 860'a büyüdü.

## 27 Aralık · Geç bağlantı ve klavyeyle yeniden deneme

- [x] Satranç yüklenirken düğme odağı bırakıyordu. Geçici bekleme durumunu aynı düğmede göster. Art arda üç dokunuş tek istek açıyor. Öğrenci ses ya da fotoğraf hazırlarken yerleşik kilit geçerli.
- [x] Deneme sunucusunda satranç betiği ve stil dosyası ayrı ayrı iki kez 503 döndürdü. Her iki denemede de odak “Tekrar dene”de kaldı. Aynı sayfada Enter veya Boşluk ile kulüp açıldı. Escape sonrasında odak “Satranç oyna”ya döndü. Büyük yazıyla yedi ekran boyutunda uyarı ve düğme birlikte görünür.
- [x] Sayfada çocuk başka bir işleme geçtiyse yavaş gelen satranç penceresini açma. 2,9 saniye gecikmeyle arkadaş, profil ve komşu düğmeye gidip geri dönme denendi. Odak almayan dokunmayı Chromium deneme sayfasında benzettik. Fiziksel Safari ve ekran okuyucu sınanmadı. Hazır paket ikinci düğme seçiminde açıldı. Gizlenme, kilit değişikliği ve ekrandan ayrılışta geçici dinleyiciler kaldırıldı.
- [x] Küçük ve büyük aynada Kucağımda ve Futbol topu için Göster, Geri al ve Kapat klavyeyle denendi. Mavi ve yeşil şapka rengi, fiyatı, odak sırası ve atölyeden dönünce denenen parça korundu. Hesaba yazma olmadı. Bağımsız teknik denetim ve erişilebilirlik denetimi geçti.

## 27 Aralık · Köşem’den açılış süresi

- [x] Doğrudan atölyeye giderken arkadaki 26 veya 28 şapka önizlemesi portreyle aynı anda kuruluyordu. İlk açılışta ürün listesi ve kartların boyutları korunuyor. Raf önizlemeleri pencere kapanınca kuruluyor. Dükkândan elle yeniden açılışta hazır önizlemeler yerinde kalıyor.
- [x] Deneme öğrencileriyle soğuk açılış, 320 × 568 ve 390 × 844 telefon, 768 × 700 yarım ekran, 1366 × 768 bilgisayar. Yalnız avatar dosyalarında 80 ms gecikme ve paylaşılan saniyede 250.000 bayt sınırı. Beş eşli ölçümde tıklamadan görünür portreye ortanca süre 2.893 ms'den 867 ms'ye indi. O ana kadar yerel sunucunun tamamladığı avatar yanıtlarının gövdesi 789.512–805.220 yerine 298.818 bayt. Gerçek ağ ölçümü yapılmadı.
- [x] Arka plan önce hareketli renk zeminini gösteriyor. Su altı mercanları ve kartların resimleri dahil, görünür görseller açılınca iki çizim anı daha beklenen altı eşli denemede 2.819–2.987 ms'den 1.098–1.613 ms'ye inildi. 320 pikselde pencere ekranı kaplıyor. İç kaydırma 119 piksel, dört seçici erişilebilir. 12 Tab geçişiyle Aynada dene’ye, Escape ile açılış kartına ulaşılıyor.
- [x] Katalog hatasını iki defa verdikten sonra tekrar deneme, şapka rafına dönüş, atölyeye elle yeniden giriş, aynaya taşıma ve 150 yıldızın değişmemesi tarayıcıda denendi. İki yeni oturum testi ve üç komşu akış bağımsız kontrolden geçti.

## 27 Aralık · Öğretmenin bitirme talimatı

- Çalışma yerelde bırakıldı. Ürün yayımlanmadı. Hareket açık, durdurma düğmesi yok. Son hız eleştirisi sonrasında hareket temposu değiştirilmedi. Bilgisayar açık kalacak.
- Tam tarama 243/851 parçada durduruldu. Tamamlanan 17.517.492 seçim ve 51.949.674 dalda kayıtlı bulgu yok. Son bağımsız görsel kayıt 773. pafta ve 79.912. hücre. 774–801 paftaları üretilmiş ama incelenmemiş. Genel onay yok.
- Ayrı çalışma ağacı `codex/oyun-atolyesi-26`, kaynak `eae9de8`. Öğretmen daha sonra devam isterse bu ağaçta doğrulama kaydı `.check/alanlar/tam-igne-27`, pafta dizini `.check/kesit/son`. Aynı girdiler için `node scripts/canli-piksel-tam.mjs --out=tam-igne-27 --spread --workers=3` bitmemiş parçaları hesaplar. Yeniden başlatma planlanmadı.
- Son tam test çalıştırmasında 666 test geçti. Ardından satranç açılışı, raf ve görünürlük için odaklı testler yapıldı. Tüm testler ve üretim derlemesi son raf düzenlemesinden sonra topluca tekrarlanmadı.

## 27 Aralık · Normal Dükkân ve yayın kararı

- Atölye ekranı, bağlantıları, hazır kombin ve favori işlemleri çıkarıldı. Ürünler aynı kimliklerle Giyin → Şapka, Giyin → Kıyafet ve Arkadaşım → Arka plan raflarında. Tümü seçimiyle renkler dahil 60 şapka, 18 hareketli kıyafet ve 20 fon erişilebilir. Satranç Kulübü ana sayfada. Hareket kendiliğinden başlar.
- Yerel deneme öğrencisinde 150 yıldızla renk denendi, iptal sonrası 150 korundu. 15 yıldızlık şapka alınınca 135 kaldı. Tak ve Çıkar düğmeleri doğru değişti. Ralli ceketi ve Su altı aynı aynada ücretsiz denendi. Escape, odağı aynayı açan düğmeye getirdi. Gerçek öğrenci verisine dokunulmadı.
- Atölye testleri kaldırılıp normal raf testleri eklendi. Genel 509, ağır görsel regresyon 7, oturum 108, ayrı paket denetimi 7 olmak üzere 631 test geçti. Tür kontrolü ve üretim derlemesi geçti. Lint 0 hata, önceden de görülen 25 uyarı. Ana pakette boyut uyarısı sürüyor.
- Filtre dışındaki kart kaldırılınca klavye odağı seçili filtreye döner. Kart kalırsa düğmede kalır. Sonuçtan veya ana sayfadan girilen Dükkân kapanınca odak ana sayfadaki Dükkân düğmesine döner. İki yeni regresyon testi düzeltmeden önce kaldı, düzeltmeden sonra geçti. Yarım ekranda filtre ve düğme, yeniden yüklemede sahiplik ve bakiye, satrançta e4 ve bilgisayarın g6 karşılığı doğrulandı.
- Tam kombin taraması için yukarıdaki kısmi sonuç geçerli. Eksik kısma onay verilmedi. Öğretmenin 27 Aralık tarihli açık yayın kararı yalnızca yazılımı kapsar.

# Arkadaşlar ve Mangala · 23 Aralık 2026

- Yaklaşık son etkinlik yalnız oturum açmış sınıf arkadaşlarına görünür. Öğretmen denemesi ve arka plan açık kalması etkinlik yazmaz.
- Her iki kişi de aynı sınıftaysa bir davet açılır. Yalnız kabul sırasında davet edenden tam iki yıldız alınır. Sohbet, ödev ve yıldız ödülü eklenmez.
- Veritabanı, arayüz ve çevrimdışı örnek aynı kuralları izler. Önce yerel kurulum, eşzamanlılık, yetki, bakiye, hamle ve öğrenci akışları sınanır. Bağımsız inceleme ve üretim derlemesinden sonra yalnız bu değişiklikler yayımlanır.
- Başlangıç 9e8e3e9. Projenin önceki yerel düzenlemeleri bu çalışmanın dışındadır.

## Doğrulama

- Yerel PostgreSQL 15 kurulum, tekrar geçiş, oturum, önizleme ve sınıf sınırı geçti. İki bağlantı ile çift kabul ve alışveriş yarışında aynı iki yıldız yalnız bir kez harcandı.
- İki kurmaca öğrenciyle davet, kabul, ek hamle, sıra, kapatıp dönme ve onaylı vazgeçme denendi. Gönderenin 8 yıldızı 6 oldu, diğer oyuncu 8'de kaldı.
- Son görülme için önceki öğretmen günlüğü kullanılmıyor. Süresi bitmiş oturumda açılan tahta temizleniyor. Ret ve süre dolumunda son açıklama görünür kalıyor.
- Mobil ve masaüstü arayüz, eski panel örnekleri, oyun mantığı, ödev ve mağaza testleri, lint ve üretim derlemesi doğrulandı. Gerçek öğrenci adına maç veya yıldız işlemi yapılmadı.

## Mangala Ligi · 26 Aralık 2026

- Güncel c515a85 sürümünden ayrı çalışma ağacı. Yeni davetleri ücretsiz yap. Önceki kesintileri koru. İstanbul haftasında ortak ödev tesliminden sonraki ilk tamamlanmış galibiyette kazanana 2 yıldız ver. Vazgeçme, süre ve tekrar istekleri ödeme üretmesin.
- İki tarafın en iyi hazine skorunu sınıf içinde göster. Çocuğun ödev ve ödül durumunu başkasına gösterme. Tek başına taş sayma ve hamle alıştırması da yapılabilsin.
- Yerel demo, izole PostgreSQL, yarış, regresyon, telefon ve masaüstü, bağımsız incelemeler ve üretim derlemesi geçince 0049 ve yazılımı doğrula. Ödev ve atamalar değişmeyecek.

### Sonuç ve doğrulama

- Ücretsiz davet, haftalık 2 yıldız, iki oyuncunun kişisel taş rekorları ve sınıf sıralaması eklendi. Yerel 3 ve 4. sınıf örneğinde karar hamlesiyle 33–15 biten oyunda kazananın 13 yıldızı 15 oldu. Sınıf sandığı 13’te kaldı. Gerçek öğrencilerle test yapılmadı.
- 375, 768 ve 1440 pikselde puansız ısınma, üç görev, hata açıklaması, yeniden deneme ve sonuç kontrol edildi. Çift sayı hesabı ve hazineye geçen toplam ayrı gösteriliyor.
- Sıfır yıldızlı davet, ilk kez katılan arkadaş, eşit sıra, kaybedenin son hamlesi, ödülsüz galibiyet açıklaması ve pazar gecesi biten maç test edildi. Planlı ödev kontrolü yalnız ilgili bölümün düğmelerine bakıyor.
- İzole PostgreSQL’de 0048’den geçiş, temiz kurulum, tekrar geçiş, rol ve oturumlar, sınıf değişimi, alışveriş, yarışan iki kabul ve son hamle denendi. Öğrenci verilerine dokunmadan yayımlanacak kapsam 0049 ve web uygulamasıdır.

## 26 Aralık · Öğretmenin son düzeltmesi

- 1c59c04 ile birleştirildi. Yukarıdaki lig ve haftalık Mangala ödülü kaldırılıyor. Yeni maçlarda iki oyuncu da koşulu görmeli. Kazanan net 2 yıldız almalı, kaybeden net 2 yıldız vermeli. Vazgeçme mağlubiyet, beraberlik ve 24 saat hareketsizlik iade. Maçta ayrılan yıldızlar dükkânda harcanamamalı. Önceki bakiye ile başlamış ücretsiz maçlar korunmalı.
- Son kapsam yalnız Mangala. Konu oyunlarına ilişkin haftalık sıralama tercihi hafızaya ayrıldı. Oyun ve ödev puanları değişmeyecek.
- Önce demo, sunucu ve ekranlar, sonra yalıtılmış PostgreSQL, eşzamanlı denemeler, telefon / yarım ekran / bilgisayar, bağımsız inceleme ve üretim derlemesi. Canlıya yalnız doğrulanan yazılım ve geçişler çıkacak. Atama, gerçek öğrenciyle deneme ve geçmişe dönük yıldız değişikliği yok.

### Teslim adayı ve doğrulama

- 5c6f161 üzerindeki ayrı konu oyunu korunarak yalnız Mangala değiştirildi. Davet 5 dakika. İki taraf da kabulden önce kuralları görür. Kabulde 2’şer yıldız ayrılır. Kazananın kendi yıldızları serbest kalır, kaybeden ona 2 yıldız verir. Kapatıp geri dönmek serbesttir. Onaylı pes kayıp, beraberlik ve son hamleden 24 saat sonra kapanış iade. Tek başına antrenman ücretsizdir.
- Önceki ücretler ve ödüller korundu. Eski maçlar ücretsiz biter. Eski davetlerin yenilenmesi gerekir. Yönetici kaybedenin bakiye kaynağını geri almışsa borç oluşmaz, kazananın önceki gelirinin kalkması aktarımı durdurmaz. Sınıf sandığına ve ödev puanına maç sonucu eklenmez.
- Deneme verisi eski ekranın erişemediği v2 kaydına taşınır. Eski teslim dosyaları aynı anahtarda kaldı. İki kopya için yer yoksa eski kayıt korunur, yıldızlı maçlar depolama sorunu çözülünce açılır. Web Locks destekleyen tarayıcılarda demo sekmeleri aynı yazma kilidini paylaşır.
- Gerçek öğrenci hesabı kullanılmadı. Kurmaca hesaplarda 5 ve 5 ile başlayıp kabulde 3 ve 3 kullanılabilir, 33–15 bitişte 7 ve 3, sınıf sandığı 50 olarak doğrulandı. 320, 375, 960 ve 1440 pikselde davet, bakiye, tahta, sonuç ve klavye kontrolleri yapıldı.
- PostgreSQL temiz kurulum, 0049 ve 0050 üzerine geçiş, tekrar, yetki, sınıf sınırı, oturum, eşzamanlı kabul, alışveriş, son hamle, pes ve iki yönde gelir silme denemeleri geçti. Ortak SQL dosyasındaki 0050 karşılaştırması kendi işlem sonuna kadar yapılır. Ayrı oyun için yapay verili kurulum ve yetki denetimi de geçti.
- Node toplu kontrolde 365 testin 363’ü geçti. Tam dolu depoda bozuk v2 kaydından geçiş için eklenen son test dahil 141 ilgili kontrol ayrıca geçti. Harici dosya isteyen iki kontrol dahil yedi hareket testi 18 Aralık öğretmen örnekleriyle ayrıca geçti. Lint hata vermedi. Önceki 25 uyarı ve Vite paket boyutu uyarısı sürüyor. Üretim derlemesi geçti.

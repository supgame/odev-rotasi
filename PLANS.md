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
- Node toplu kontrolde 365 testin 363’ü geçti. Tam dolu depoda bozuk v2 kaydından geçiş ve eski PIN yenileme dahil 142 ilgili kontrol ayrıca geçti. Harici dosya isteyen iki kontrol dahil yedi hareket testi 18 Aralık öğretmen örnekleriyle ayrıca geçti. Lint hata vermedi. Önceki 25 uyarı ve Vite paket boyutu uyarısı sürüyor. Üretim derlemesi geçti.

## 28 Aralık · Sade Mangala

- Yazılı antrenmanın yerine çocuğun başladığı, bilgisayara karşı tam bir el koy. Arkadaşla oynarken aynı tahta kullanılsın. Yıldız, davet, sıra ve sunucu sözleşmesi korunsun.
- Dağıtımı, kaleye girişi, iki yakalama türünü ve el sonunda kalan taşların toplanmasını göster. Oynatma sırasında ikinci hamleyi engelle. Çevrimiçinde yalnız doğrulanan hamleleri canlandır.
- Kural ve oturum denemeleri, küçük ve geniş ekranda görüntü ve hareket, bağımsız inceleme, derleme ve yayın kontrolü. Ödevlere ve öğrenci kayıtlarına dokunma.

### Uygulama ve doğrulama

Bilgisayar ve arkadaş maçı aynı tahtayı kullanıyor. Yalnız dolu alt kuyular sırası geldiğinde seçilebiliyor. Taşlar sırayla dağılıyor, kaleye giriş ve kazanılan taşlar ayrı gösteriliyor. Hareket azaltma tercihinde taşların izlediği yol düzleşiyor. Ekrana kural, ipucu veya görev eklenmedi.

- Arkadaş maçında aynı tahta iki kuyuyla da oluşabiliyorsa onaylı işlemde seçilen kuyu kullanılıyor. Birlikte gelen ek hamlelerde aynı taş aktarımlarını veren diziler oynatılıyor. Güvenle çıkarılamayan eski hamlelerin yerine güncel konum gösteriliyor.
- Telefonda üst üste gelen çift basamaklı skorlar ve 24 taştan sonraki kale çizimi düzeltildi. 320, 375, 540 ve 1440 pikselde dağıtım, yakalama ve sonuç örnekleri denendi. Kurmaca hesaplarla kapanış 33–15 oldu. Fiziksel cihaz ve gerçek öğrenci hesabı kullanılmadı.
- Son sürümde 165 oyun, oturum ve yakın akış testi geçti. Geniş kontrolde geçen 471 teste ek olarak, dış dosya isteyen iki test de dahil yedi hareket testi kaynak dosyalarla çalıştı. Yalıtılmış PostgreSQL üzerinde Mangala ve eşzamanlı yıldız işlemleri geçti. Üretim derlemesi ve tip denetimi başarılı. Önceden bulunan 25 lint uyarısı ve paket boyutu uyarısı sürüyor.
- Veritabanı, ödevler, atamalar ve öğrenci kayıtları değişmedi.

## 29 Aralık · Çarpma Kupası

4. sınıfta ×10, ×100, ×25 ve ×50 için beşer kısa işlem. Başla ile 5 dakika, öğrenci başına bir hak. Sıralamada önce doğru sayısı, eşitse geçen saniye, ikisi de eşitse ortak derece. Ödülü öğretmen belirler.
- [x] Öğrenci girişinde ve öğretmen panelinde aynı liste. Ödev ve yıldızlara dokunmadan bağımsız çalışma.
- [x] Yerel deneme, kopma, süre, kayıt, rol ve sıralama testleri, ilk okuma ve ekran denetimi.
- [x] 0054 canlıda doğrulandı. Yayın sonrası iki giriş için doğrulama kaydı öğretmen klasöründe tutulur.

### Yerel kabul

Öğrenci ekranının açık ödevden bağımsız yarış ve sıralama girişleri ile öğretmen panelinin Çarpma Kupası sekmesi hazır. Önizlemede deneme puanı gerçek sıralamaya yazılmaz. İlk iki aşamanın yerel kabulü tamamlandı. 20 işlemin yönergeleri ve cevapları bağımsız okundu. Gerçek öğrenci hesabı kullanılmadı.

- İzole PostgreSQL üzerinde temiz kurulum, 0053 yükseltmesi, tekrar, ikinci bağlantı, süre sonu, sınıf, yetki ve oturum sınırları geçti. Dört çarpanın dağılımı ve SQL ile örnek ekranın eşitliği sınandı.
- Chrome denemesinde 19/20 ile biten tur iki listede aynı sırada görüldü. Öğretmen denemesinde 20/20 canlı listeden ayrı kaldı. İki başarısız ağ kaydı, yeniden açılış, cevap değiştirip silme, sayısal klavye, fiziksel Enter, süre sonu, uzun ad ve ortak sıra denendi. 320, 375, 960 ve 1440 piksel tarayıcı ölçüleri kullanıldı.
- Geciken okumaya rağmen Başla ve yanıt kaydı doğrudan gönderiliyor. Süre sonunu sunucu kesinleştiriyor. İki sekmenin farklı cevaplarında geri dönülen sorunun kilitlenmesi ve 320 pikselde başlık çakışması giderildi. Üç sorun tekrar sınandı.
- Geniş taramada 474 test, ayrı öğretmen sürüm testlerinde 4, örnek dosyalı hareket testlerinde 7 test geçti. Düzeltme sonrası ilgili 160 test, tip ve üretim derlemesi geçti. Eski 25 lint uyarısı ve paket boyutu uyarısı sürüyor.
- Sayaç, sunucunun ölçüm anına göre eşitlenir. Eski bir yanıt geri sayımı uzatamaz. Sıfırda yeni giriş durur. Açık veritabanı okuması sırasında başka bağlantıdan son yanıtın kaydı ayrıca geçti.

## 29 Aralık · Çarpma Kupası, deneme girişi ve ödül görünümü

- İki sınıfta doğrulanmış deneme kimliğine özel dört haneli giriş. Gerçek öğrenci oturumu üretme, diğerlerinin beş haneli kuralını ve geçmişini koru.
- Yalnız denemede “Testi fulle” ile yirmi işlemi tek dokunuşla çöz. Puan ve yıldızlar gerçek sınıfa yazılmasın.
- Öğrenci ve öğretmen sıralamalarında her satırın anlık yıldız karşılığını, eşit dereceleri ve kişinin sonucunu göster. Önceki kupadaki 6/4/2 düzeni. Yıldız dağıtımı yok.
- Canlıda yalnız 3. sınıfta bir deneme kaydı olduğu ve bu hesabın yarışmaya katılmadığı doğrulandı. İki profilin kurulumu özel yönetici işlemiyle yapılır. Öğretmenin giriş hareketleri kaydı korunur.
- Geçici PostgreSQL üzerinde iki kurulum, tekrar uygulama, PIN kilidi, yarışma, oturum ve eşzamanlılık sınamaları geçti. Sahte veride kurulum ve iki profilin girişi de denendi. 479 genel test geçti. Öğretmen açıkken listeyi okuma yetkisi düzeltildi. Son 174 odaklı test ile üretim derlemesi geçti. Lintte 25 eski uyarı bulunuyor.
- Chrome’da 320 piksel ve geniş ekranda iki ödül tablosu, giriş, tam puan, yanlış girildikten sonra tamamlama, yeniden deneme ve öğretmen önizlemesi kontrol edildi.

## 29 Aralık · Yalnız öğretmene açık oyuncu görünümü

- Öğrenciye dönen ad, arkadaş, etkinlik, oyun ve sıralama verilerinden deneme profillerini ayır. Eski kimlikle anonim giriş ve davet engellensin. Profiller ve öğretmen yetkileri korunsun.
- Öğretmen hesabından özel giriş, iki sınıfta gerçek öğrenci ana sayfası ve yerel “Testi fulle” kullanılabilsin. Sınıf sırası salt okunur kalsın. Kişisel deneme derecesi herkese açık listelere eklenmesin.
- Ön kontrolde denemelere bağlı eski kupa girdisi, gerçek oturum, açık maç, etkinlik görünürlüğü veya teslim bulunmadı. Kabul için iki kurulumda yalıtım, canlı oyuncu akışı, farklı ekranlar, sürüm ve yetki sınamaları yapılacak.
- Özel giriş öğretmen oturumu ve oyuncu şifresini birlikte denetliyor. Öğrenci ana sayfası sınıf verilerinin kopyasını kullanıyor. Çarpma derecesi ve ödül tahmini sınıf tablosundan ayrıldı. İlk incelemede bulunan PIN’siz önizleme yolu kapatıldı, yanlış şifrede odak ve ödül açıklamaları düzeltildi.
- Yerel yükseltme, temiz kurulum, iki kez çalıştırma ve komşu oyun testleri geçti. Genel 481 test ve son 175 odaklı test geçti. Üretim derlemesi başarılı, lintte önceki 25 uyarı duruyor. Canlı doğrulama için hazır.

## 1 Ocak 2027 · Güncel sınıf kupası ve geçmiş ödüller

- [x] Yayındaki sürümü, iki sınıfın Kış Rotası paketlerini, eski kupaların ödül kurallarını ve Mangala davet yolunu doğrula.
- [x] Tek işlemde Çarpma Kupası'nı kapat ve 6/4/2 yıldızı yalnız bir kez ver. Buzda Gol'ün otomatik kazanımlarını koru. Eski oyun ve sıralama girişlerini kaldır.
- [x] Öğrenci ana ekranında ve öğretmen Sıralama sekmesinde aynı son açılan sınıf kupasını göster. Kapanan son kupayı koru, sıradaki açılınca değiştir. Deneme ve gerçek sınıf kayıtlarını ayır.
- [x] Yükseltme, temiz kurulum, eşzamanlı ödeme, yetki, sınıf ayrımı, boş sıra ve kapanış sınandı. İki düzeyde eski veya boş sayfa, geçici kesinti, geciken istek ve kabul edilmiş teslim için geçiş testleri eklendi. Teslim anında değişen kupa, eski cevapları yeni sorulara taşıyamaz.
- [x] Genel koşuda 670 sınama geçti. Dışarıdan tarihli panel dosyası isteyen iki kontrol, 18 Aralık kaynakları verilerek ayrıca geçti. Düzeltme sonrası 223 odak testi ve kayıt ekranındaki son değişiklikten sonra ilgili 146 test geçti. Lint ve üretim derlemesi başarılı. Yerel PostgreSQL denemesinde ilgisiz zamanlayıcı kurulumu taklit edildi.
- Yayın denetimi için bağımsız inceleme, gerçek şubede ödeme ve erişim kontrolü, iki sınıfın son kupa başlığı ve canlı paketin karşılaştırılması gerekir. Kapanış ve sürüm bilgisi proje notunda tutulur.

1. SQL Editor'da `migrations/` altındaki dosyalar sırayla çalıştırılır (0001, 0002, 0003...). 0003 avatar kataloğudur, tekrar çalıştırılabilir.
2. Authentication → Users → Add user → Create new user (Auto confirm işaretli). Tek öğretmen kullanıcısı.
3. `seed_sinif.sql` çalıştırılır: DOGANLI sınıfını bu kullanıcıya bağlar.
4. Authentication → Sign In / Providers → "Allow new users to sign up" kapalı.
5. Öğrenciler ve ödevler öğretmen panelinden (`/#/ogretmen`) eklenir. `seed_demo.sql` yalnız deneme içindir.

Tek dosyayla kurulum için önce Authentication bölümünde öğretmen kullanıcısını oluştur, ardından `KURULUM_TEK_SEFER.sql` dosyasını çalıştır.

## 0027 · Bireysel ödevler

Mevcut kurulumda `migrations/0027_bireysel_odevler.sql` dosyasını SQL Editor'da çalıştır, ardından bireysel ödev ekranlarını içeren uygulamayı yayınla. Bu geçiş 0023'ün bulunduğu kurulumda bağımsız uygulanır. Yeni kurulumda `KURULUM_TEK_SEFER.sql` 0027'yi içerir. Geçiş Supabase Cron (`pg_cron`) uzantısını etkinleştirir. Yerel PostgreSQL'de uzantı kurulu ve `shared_preload_libraries` listesinde olmalıdır.

Öğretmen bir ya da daha çok öğrenciye fotoğraf veya ses görevi atar. Seçilen öğrenciler görevlerini süre dolmadan bir kez teslim eder. Teslim edilen dosyayı sınıfın öğretmeni yedi gün açabilir. Her dakika çalışan `odev-rotasi-expired-task-media` işi süresi dolan dosyaları siler. Teslim tarihi panelde kalır.

`tests/bireysel_odevler.sql` dosyası yalnız deneme veritabanında çalıştırılır. Test geçici verilerle atamayı, yetkileri, teslimi, süreyi ve temizliği doğrular, ardından işlemi geri alır.


## 0046 · Sohbetsiz sınıf, sistemin verdiği 5 haneli şifre (güncel)

0045 kuruluysa yeni uygulamayı yayımlamadan önce `migrations/0046_sohbetsiz_bes_hane.sql` dosyasını bir kez uygula. Yeni kurulumda `KURULUM_TEK_SEFER.sql` bunu içerir. İkinci çalıştırma şifreleri ve oturumları değiştirmez.

- Sohbet ve kombin gönderme tamamen kalkar: mesaj RPC'leri silinir, öğrenci ekranında yazışma yoktur. Arkadaş profilleri açık kalır. Eski mesaj satırları silinmez, yalnız erişim kapanır; 30 günlük temizlik işleri aynen çalışır.
- Her öğrenciye sistem, sınıfında benzersiz 5 haneli şifre verir. Öğrenci ilk girişte şifre seçmez. Boş ya da 4 haneli şifresi olan hesaplara yeni şifre atanır ve onların eski oturumları kapanır. Geçerli şifreler ve oturumları değişmez.
- Öğretmen: yeni kayıtta şifre otomatik gelir, sıfırlama yeni şifre atar ve öğrencinin oturumlarını kapatır, önizleme sohbetsiz çalışır.
- Yerel kontrol: `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/sohbetsiz_bes_hane.sql` (deneme veritabanı, işlem geri alınır) ve `node --test scripts/sohbet-yok-test.mjs`.

## 0041 · Sohbette kombin kartları (geçmiş, 0046 ile kalktı)

0041 kombin kartlarını sohbete eklemişti. Aşağıdaki 0030–0040 notları ve bu not yalnız geçmiş içindir; güncel davranış için 0046'ya bak.

## 0030–0040 · Sınıf, ödevler ve görünüm (geçmiş; mesaj ve şifre maddeleri 0046 ile geçersiz)

Mevcut 0029 kurulumu için sıralama şöyledir. Uygulama yeni veritabanı işlevlerinden sonra yayımlanır. Tek kurulum dosyası boş veritabanı içindir.

1. `0030_sonraki_odev_saati.sql` önceki öğrenci ekranına açılış saatini sağlar.
2. `0031_sinif_mesajlari.sql` sınıf mesajlarının ilk sürümünü ve izinleri kurar. Yalnız öğretmen bir hesabın şifresini sıfırladığında, aktif mesaj geçmişi varsa yeni bir şifre üretir. Mevcut şifre ve oturumlar kurulumda değişmez.
3. `0032_poz_kiyafet.sql` gol pozuyla kıyafetin birlikte takılmasına izin verir.
4. `0033_planli_konular.sql` planlı saat ve iki konu için öğrenci ekranını tek sorguda okur.
5. `0034_ogrenci_oturum_kapat.sql` çıkış yapan cihazın oturumunu iptal eder.
6. `0035_hesap_etkinligi.sql` öğretmen onayını kaldırır. Mesajı alıcı doğrudan görür. Hesap hareketlerini okumak için sınıfın sahibi olan öğretmen gerekir. Öğretmen ve öğrenci arayüzlerini bu geçişle birlikte güncelle. Eski arayüzün gönderim öncesi onay açıklaması artık geçerli olmaz.
7. `0036_vlahovic.sql` VLAHOVIĆ 9 · Juventus 24/25 formasını 35 yıldızla kataloğa ekler ve mevcut forma takma kurallarını uygular. Satın alma ve takma testi için `bash scripts/pg-vitrin-test.sh` çalıştırılır.
8. `0037_fiyatlar.sql` ilk uygulamada önceki alış fiyatlarını saklar ve 82 ürünün fiyatını değiştirir. Yalnız bir kez, 0036 sonrasında uygula. Artık tüm saç modelleri yıldızlı. Ücretsiz 18 seçenek ten tonları ve temel görünümlerden oluşur. Onaylanan fiyatı ileten arayüzü veritabanı güncellendikten sonra yayımla. Geçiş ve fiyat testleri için `bash scripts/pg-fiyatlar-test.sh` çalıştır.
9. `0038_hayvansiz_baslangic.sql` birlikte takma işleminde yalnızca takılmış hayvanın pozunu hesaba katar. Eski hesap simgesi kolu meşgul etmez. Öğrenci verileri, alışlar ve bakiyeler değişmez. Deneme veritabanında `bash scripts/pg-fiyatlar-test.sh` ve `bash scripts/pg-vitrin-test.sh` ile kontrol edilir.
10. `0039_ogrenci_onizleme.sql` sınıf sahibinin kendi oturumuyla öğrenci ekranını ve ortak ödev denemesini okumasını sağlar. Yerel yükseltmeyi ve sıfırdan kurulumu sınamak için `bash scripts/pg-onizleme-test.sh` çalıştırılır.

11. `0040_mesaj_bekleme.sql` dakika ve gün kotaları ile hazır not tekrar engelinin yerine sohbete özel bekleme getirir. Aynı öğrencinin peş peşe gönderimleri 2, 4, 6 saniye diye artar ve en çok 20 saniye bekletir. Karşıdan yanıt geldiğinde veya sohbette en az 60 saniye mesaj olmadığında seri sıfırlanır. Sunucu kalan süreyi gönderim sonucunda ve `student_messages_with_wait` sorgusunda milisaniye olarak döndürür. Yerel yükseltme, sıfırdan kurulum ve eşzamanlı gönderim için `bash scripts/pg-mesaj-bekleme-test.sh` çalıştırılır.

0035 için 0027 ile kurulan `pg_cron` gereklidir. 30 günlük süreyi sorgular uygular. Fiziksel temizlik işlerini `cron.job` içinde kontrol et. `odev-rotasi-expired-messages` her saat 17. dakikada, `odev-rotasi-expired-activity` 23. dakikada çalışır. Mesaj metninin süresi dolsa da daha yeni okuma hareketi kendi 30 gününü tamamlar.

0035 geçişinde bekleyen mesajlardan hâlâ geçerli olanlar, alıcı ilk girişini yaptıysa ve iki taraf da aynı sınıftaysa doğrudan iletilir. Reddedilmiş mesajlar kapalı kalır. Eski oturum, giriş denemesi, alışveriş ve teslimlerden yalnız mevcut satırlarla sınıfı doğrulanabilenler aktarılır. Yerel yükseltme ve sıfırdan kurulum denemesi için proje kökünde `bash scripts/pg-etkinlik-test.sh` çalıştırılır. Uygulama ayrıntıları [veri sözleşmesinde](../docs/SOZLESME.md).

### 18–21 Aralık 2026 ortak ödev defteri

0041 bulunan eski kuruluma `migrations/0042_defter.sql` bir kez uygulanır. Yeni kurulumda bu adım tek seferlik kurulum dosyasına dâhildir. `bash scripts/pg-defter-test.sh` geçici PostgreSQL ile yetki ve teslimi sınar.

`python3 scripts/defter-paketle.py /yerel/paket/dizini` iki özel öğretmen yükleme dosyasını `.check/` altında üretir. Soru metinleri ve cevap anahtarları bu dosyalardadır. Bunları Git veya Pages üzerinden dağıtma. Uygulamadaki `src/workbook/hashes.ts` dosyası yalnız doğrulama özetlerini içerir. Öğretmen paneli, yalnızca açılmamış ve teslim gelmemiş eşleşen eski kayıtları yerinde günceller.

Öğrenci, açık olduğu sürece kendi sınıfının defterini `read_workbook` ile alır. `submit_workbook` aynı ödev için tek teslim kabul eder. Yanıtlarda seçenek numarası sıfırdan başlar. Yazılı ve uygulamalı yanıtlar metindir. `total` tüm soruları, `correct` ve `items` yalnız seçenekli soruları kapsar. Öğretmen açık yanıtları Sonuçlar ekranında okur. Yıldız hesabı teslim için 10 ve otomatik değerlendirilen her doğru için 1 yıldızdır.

### 0043 · Gönderilmemiş yanıtlar

0042 kuruluysa önce `migrations/0043_odev_ilerleme.sql` dosyasını bir kez çalıştır. Yeni kurulumda bu adım `KURULUM_TEK_SEFER.sql` dosyasına dâhildir. İki yolu ve eşzamanlı teslimi yerel PostgreSQL ile sınamak için `bash scripts/pg-ilerleme-test.sh` çalıştır.

Öğretmen **Sonuçlar** sekmesinde ödevi seçip öğrencinin **Cevapları incele** düğmesine basar. Liste sekme görünürken 30 saniyede bir yenilenir. **Yenile** düğmesi son kayıtları hemen getirir. Kısmen doldurulan sorular ayrı gösterilir. Yalnız cevaplanan seçenekli soruların doğru ve yanlış sayıları hesaplanır. Açık yanıtları öğretmen inceler.

Eski yerel taslaklar açık ödev aynı tarayıcıda yeniden açılınca aktarılır. Kaydedilmiş yanıtların öğretmene görünmesi ödevi teslim etmez. Önizleme, gerçek çalışmalara yazmaz. Sunucudaki taslak, öğrenci gönderince veya öğretmen kâğıttan sonuç girince kaldırılır. Süre dolunca öğretmen kaydedilmiş taslağı görebilir. Öğrencinin kaldığı yerden devam etmesi için aynı tarayıcıdaki yerel kayıt kullanılır.

### 0045 · Bireysel ödevde adım sesleri

0044 kuruluysa `migrations/0045_adim_sesleri.sql` dosyasını bir kez uygula. Yeni kurulumda bu adım `KURULUM_TEK_SEFER.sql` dosyasına dâhildir.

`teacher_create_audio_task` yeni sesli görevin kayıt sayısını (1–16) saklar. Öğrenci, eski tekil RPC ile gönderse de yalnızca beklenen sayıda kayıtla teslim tamamlanır. Yeni sesli görevler bu RPC ile açılır. Eski sesli atamalar ve teslimler korunur. Fotoğraf görevi mevcut `teacher_create_task` ile açılır.

`submit_task_clips` sıralı 2–16 ses kaydını tek teslimde kabul eder. Her kayıt en çok 1 MiB'dir ve 0027 ile aynı ses biçimlerini kullanır. İlk kayıt mevcut medya tablosundadır. Ek kayıtlar ona bağlıdır ve mevcut 168 saatlik temizlikle birlikte silinir. Öğretmen sınıfına ait kayıtları `teacher_task_clips` ile sıra numarasına göre alır. Eski tek ses ve fotoğraf da bu sorguda tek elemanlı dizi olarak döner. Yerel yükseltme, tek kurulum, yetkiler ve eşzamanlı teslimi denemek için `bash scripts/pg-adim-ses-test.sh` çalıştırılır.

### 0050 · 26 Aralık haftalık oyunları

0049 kuruluysa `migrations/0050_yildiz_oyunu.sql` dosyası tek başına yeterlidir. Yeni kurulumda aynı SQL, `KURULUM_TEK_SEFER.sql` dosyasının 0050 bölümündedir. Tekrar çalıştırma puanları korur. Öğrenci ana ekranı veya oyun erişimi bakım için kapatılmışsa bu geçiş erişimi açmaz.

`save_star_round` geçerli öğrenci oturumu, açık ödev, aynı sınıf ve seviye ile geçerli 40 yanıtlı çevrimiçi teslim ister. Paket kimliği, sırayla her sorunun `id`, `type`, `text` ve `options` alanlarından oluşan JSONB dizisinin UTF-8 SHA-256 özetidir. Ödevin cevap anahtarı ve açıklamaları bu özete girmez. Altı tur, seçeneklerin karıştırılmadan önceki sıfır tabanlı indisleriyle gönderilir. Her turdaki seçenek sayısı ve oyun anahtarı `src/review/starRounds.json` ile karşılaştırılarak sınanır.

Öğretmen bir ödevin sorularını bu paketlerden biriyle değiştirirse önceki sürümü teslim etmiş öğrenci bu ödevin sıralamasına giremez. Özgün paket sonradan geri yüklenirse onu gerçekten teslim eden öğrenci hakkını korur. Bu ayrım için yalnız hedef pakete giriş ve çıkışta, o ödeve ait mevcut 40 yanıtlık çevrimiçi teslimlerin kimlik özeti ve ilk sürümün eşleşme bilgisi özel tabloda tutulur. Ödev silinince bu kayıtlar da silinir. Geçişten önceki değişikliklerin geçmişi tutulmadığı için o tarihte var olan teslimlerde özgün soru metni geriye dönük doğrulanamaz.

Oyun puanlarından yalnız teslim başına en yükseği saklanır. Teslim silinirse puanı da silinir. Sıralamada sadece aynı ödevi çevrimiçi tamamlayıp oynayan sınıf arkadaşları görünür. Eşit puanlar aynı sırayı alır. Öğrenci ve teslim kimlikleri, cinsiyet, ödev yanıtları, yıldızlar ve oturum bilgileri dönmez. Oyun ödevin sonucunu ve bakiyeyi değiştirmez.

`bash scripts/pg-star-test.sh /yerel/acik-sorular.json` yalnız geçici bir PostgreSQL kümesinde yükseltmeyi, temiz kurulumu, tekrar uygulamayı, yarışları ve önceki oyunları sınar. Dosya 3 ve 4 anahtarlarında 40'ar açık soru içermelidir. Bu dosyayı depoya ekleme. Yol verilmezse betik önce `src/review/starAssignments.json` dosyasını arar. Dosya yoksa veya `--synthetic` verilirse yapay sorular kullanır ve yalnız geçici SQL kopyalarındaki iki özeti değiştirir. Yapay sınama gerçek paket imzalarını doğrulamaz.


### 0051 · İki yıldızlı Mangala

Mevcut kurulumda `migrations/0051_mangala_yildiz.sql` bir kez çalıştırılır. 0049 veya 0050 üzerine uygulanabilir. Yeni kurulumda aynı bölüm tek seferlik dosyada bulunur. Önceki maçları ve yıldız geçmişini korur. Yeni istemcide karşılıklı maçlar için kabulde iki taraftan 2 yıldız ayrılır. Maç kesinleşince kaybedenden kazanana 2 yıldız geçer. Mangala Ligi ve haftalık ödül kalkar. Geçişin ayrıntıları `docs/SOZLESME.md` içinde yer alır. Yarış ve yetki denetimleri için `bash scripts/pg-mangala-race.sh` geçici bir yerel küme kurar.

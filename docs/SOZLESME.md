# Ödev Rotası — veri ve RPC sözleşmesi (MVP)

Köy okulu, birleştirilmiş 3. ve 4. sınıf, ~10-20 öğrenci. Hafta sonu tekrar ödevi.
Tek sabit link (WhatsApp grubuna sabitlenir). Cuma öğretmen seti yükler, link o setin açık olduğu sürede onu gösterir.

## İlkeler
- Gerçek isim, fotoğraf, veli telefonu tutulmaz. Öğrenci `display_name` (ör. "Kaplan Ali" ya da sadece "Ali K.") ve kendi avatarıyla görünür.
- Öğrencinin şifresini sistem verir: 5 haneli PIN, sınıf içinde benzersiz. Öğrenci şifre seçmez. Öğretmen panelinde görünür (kullanıcı kararı), sıfırlanabilir. Bu yüzden düz metin tutulur; şifre yalnız bu uygulamaya ait.
- Sınıf içi sohbet ve kombin gönderme yoktur (0046). Öğrenciler yalnız birbirinin profilini görür.
- Puanlama sunucuda. Cevap anahtarı öğrenciye giden veride YOK.
- Öğrenciler birbirinin puanını/yıldızını GÖRMEZ. Birbirinin avatarını ve taktığı aksesuarı görür. Sınıfın ortak yıldız hedefi görünür.
- Yıldız: set tamamlama = 10, her doğru = +1. Bir set için yıldız yalnız ilk gönderimde verilir. Kâğıttan çözen öğrenciye öğretmen elle aynı yıldızı ekleyebilir.

## Tablolar
- `classes(id uuid, name text, code text unique, teacher_id uuid -> auth.users, goal_target int default 300, goal_reward text)`
- `students(id uuid, class_id, display_name text, animal text, grade int check 3|4, pin text not null, stars_bonus int default 0, equipped jsonb default '{}', gender text null check 'kiz'|'erkek', created_at)`
  - `gender` (0015) yalnız dükkândaki öneri sırasını etkiler. Her öğrenci aynı yüz, ten, saç ve mavi tişörtle başlar. Başlangıç saçı takılı bir ürün sayılmaz. Saçını değiştiren öğrenci ilk modeli yeniden seçmek için 5 yıldız öder. Eşya kilitlemez, değişince alımlar ve takılılar korunur. Öğretmen ekleme sırasında ya da listeden değiştirir.
  - `pin` (0046): `[1-9][0-9]{4}`, aynı sınıfta benzersiz. Hesap eklenirken ve sınıf değişince sistem üretir, gönderilen değer yok sayılır. Hepsi aynı rakam ve ardışık sayılar (12345, 98765) verilmez.
  - `equipped`: `{ "<yuva>": "<eşya id>" }`, yuvalar: skin, hair, hcolor, hat, glasses, clothes, ccolor, face, pet, bg. Boş yuva başlangıç görünümünü alır. Öğrenci hayvansız başlar. Eski `animal` alanı sahiplik veya seçim sağlamaz. Satın alma yalnızca envantere ekler. Öğrenci Tak ile `equipped.pet` seçer, Çıkar ile o yuvayı boşaltır. Aynada deneme geçicidir. Yanımda temel duruştur. Kucak ve omuz ayrıca seçilir.
- `assignments(id uuid, class_id, grade int, title text, opens_at timestamptz, closes_at timestamptz, questions jsonb, created_at)`
  - `questions`: `[{ "id": "q1", "type": "mc" | "tf", "text": "...", "options": ["..",".."], "answer": 0, "explanation": "..." }]`
  - `tf` için options `["Doğru","Yanlış"]`.
- `submissions(id uuid, assignment_id, student_id, answers jsonb, correct int, total int, stars_earned int, source text 'online'|'kagit', created_at, unique(assignment_id, student_id))`
- `shop_items(id text pk, slot text, name text, price int, legacy_price int)` — `src/avatar/catalog.ts`'den üretilir (0003-0005). Fiyatı 0 olanlar bedava alınır (dükkan önce alır, sonra takar).
- `purchases(student_id, item_id, price_paid int, created_at, pk(student_id,item_id))`
- `student_sessions(token text pk, student_id, created_at, expires_at)` — 60 gün.
- `login_attempts(student_id, at timestamptz)` — 10 dakikada 5 yanlış PIN'den sonra kilit.

Yıldız bakiyesi = sum(submissions.stars_earned) + stars_bonus − sum(purchases.price_paid). Fiyat değişince önceki alışların tutarı değişmez.

## Öğrenci RPC'leri (anon çağırır, SECURITY DEFINER, search_path sabit)
Hepsi `jsonb` döner. Hata: `raise exception` ile kısa Türkçe mesaj kodu (`PIN_HATALI`, `KILITLI`, `OTURUM_YOK`, `YETERSIZ_YILDIZ`, `ZATEN_GONDERILDI`, `SET_KAPALI`).

1. `roster(p_class_code text)` → `{ class: {name}, students: [{id, display_name, animal, grade, equipped, has_pin, gender}] }`
2. `student_login(p_class_code text, p_student_id uuid, p_pin text)` → `{ token }`
   - Yalnız atanmış 5 haneli şifre kabul edilir. Şifre kaydetme yolu yoktur. 10 dakikada 5 yanlıştan sonra kilit.
3. `student_home(p_token text)` → 
   ```
   { me: {id, display_name, animal, grade, stars, equipped, gender},
     owned: [item_id],
     assignment: null | {id, title, closes_at, questions: [{id,type,text,options}]},   // cevapsız
     my_result: null | <submit_assignment çıktısı>,
     past: [{title, correct, total, stars_earned, created_at}],
     classmates: [{id, display_name, animal, equipped, gender}],      // yıldız YOK
     goal: {target, reward, current} }                          // current = sınıfın toplam kazanılan yıldızı (harcama düşülmez)
   ```
   - `assignment`: öğrencinin sınıfı ve grade'i için now() between opens_at and closes_at olan en yeni set.
4. `submit_assignment(p_token, p_assignment_id uuid, p_answers jsonb /* {"q1":0,...} */)` →
   `{ correct, total, stars_earned, items: [{id, given, answer, ok, explanation}] }`
5. `buy_item(p_token, p_item_id text, p_expected_price integer)` → `{ stars, owned }`. Yeni edinimde onaylanan fiyat güncel tutardan farklıysa `FIYAT_DEGISTI` döner. Eski iki parametreli çağrı geçişten önceki fiyatı esas alır. Tekrar satın alma ikinci kez yıldız düşürmez.
6. `equip_item(p_token, p_slot text, p_item_id text|null)` → `{ equipped }` (sahip olmadığı eşyayı takamaz)
7. `set_my_gender(p_token, p_gender 'kiz'|'erkek')` → `{ gender }` (hata: `CINSIYET_GECERSIZ`; eşyalara dokunmaz)

## Öğretmen
Supabase Auth (e-posta + şifre). RLS: öğretmen yalnız `classes.teacher_id = auth.uid()` olan sınıfın satırlarını görür/yazar.
- students CRUD (pin ve gender dahil görür/değiştirir), assignments CRUD, submissions okuma, kâğıt için `teacher_add_paper(p_assignment_id, p_student_id, p_correct int)` RPC (source='kagit', yıldız = 10 + correct).
- `teacher_reset_pin(p_student_id)` sistemin ürettiği yeni 5 haneli şifreyi atar (eskisinden ve sınıftakilerden farklı), öğrencinin bütün oturumlarını ve başarısız giriş sayacını kapatır. Öğretmen yeni şifreyi öğrenciye özel olarak iletir. Yeni kayıtta da şifre sistemden gelir.
- `teacher_student_preview(p_class_id, p_student_id)` oturum açmış sınıf sahibine, seçilen öğrenci o sınıftaysa `{ home, tasks, practice }` döndürür. `home` öğrenci ekranıyla aynı takvimi ve cevap anahtarı çıkarılmış soruları kullanır. Geçmişte yalnız seçilen sınıftaki teslimler görünür. `tasks` seçilen öğrenciye atanmış, süresi dolmamış bireysel ödevlerdir. `practice` açık ortak ödevi, açık ödev yoksa en yakın planlı ortak ödevi cevap anahtarıyla verir. İkisi de yoksa `null` döner. Bu okuma öğrenci oturumu açmaz, oturum anahtarı döndürmez, medya yüklemez ve hiçbir öğrenci kaydını değiştirmez.

## Bireysel ödevlerde ses kayıtları (0045)

- Her okuma, soru ve sayma grubu için ayrı kayıt alınır. Aynı gruptaki şekil satırları tek cevaptır. Kayıt sırasında adım değiştirilmez. Çocuk dinlediği adımı yeniden kaydedebilir. Gönderilmemiş kayıtlar yalnızca oturum belleğinde tutulur.
- Yeni sesli görevlerde `teacher_create_audio_task` beklenen kayıt sayısını saklar. Sunucu teslimin sonunda öğrenciye ait kayıtları sayar. Eksik veya fazla kayıt varsa bütün teslimi geri alır. Daha önce atanmış görevlerin sayısı geriye dönük belirlenmez.
- Her kaydın süresi en fazla 60 saniye, boyutu en fazla 1 MiB'dir. Tek ses veya JPEG için `submit_task` kullanılır. Birden fazla ses için `submit_task_clips(p_token, p_task_id, p_clips text[])` içerik sırasındaki 2–16 kaydı tek işlemde teslim eder. Hazırlık ve gönderim için ses istenmez. Bir kayıt geçersizse teslim gerçekleşmez.
- `teacher_task_clips(p_task_id, p_student_id)` yalnız sınıfın öğretmenine sıralı dosyaları verir. Eski tek sesli teslimler ortak kayıt olarak açılır. Çoklu teslimde yalnız o adıma ait kayıt açılır. Soru ve ses sayısı uyuşmuyorsa başka bir yanıt gösterilmez.
- İlk dosya `individual_task_media` tablosunda kalır. Ek sesler `individual_task_clips` tablosunda bu dosyaya bağlıdır. Teslimden 168 saat sonra tüm dosyalara erişim kapanır. Mevcut temizlik görevi ilk dosyayı silince ek sesler de silinir. Teslim tarihi korunur.

## Sınıf ekranı ve takvim

- `student_home_with_schedule(p_token)` öğrenci ekranını ve kendi sınıf düzeyindeki bir sonraki açılışı aynı anda okur. Açık ödev varken normal `student_home` yanıtı döner. Açık ödev yoksa `next_opens_at` zaman damgası veya null olur. Sadece standart iki konulu başlıkta `next_topics` gelir. Planlı sorular ve cevaplar açılmaz.
- `student_logout(p_token)` yalnız verilen oturumu iptal eder. Başka sekmede oturum değişirse eski öğrenciye ait ekran ve taslak belleği kapanır.
- `equip_together` gerçek çakışmalar için kullanılır. Gol sevinci ile kıyafet ve şapka birlikte kalır. Elde nesne ve iki el kullanan poz aynı anda takılmaz. Satın alınmış ürünler korunur.

## Arkadaş profilleri

- Sınıf içi sohbet ve kombin gönderme kaldırıldı (0046). Mesaj ve kombin RPC'leri silindi: `student_message_counts`, `student_messages`, `student_messages_with_wait`, `student_read_messages`, `student_send_message`, `student_send_outfit`. Öğrenci ekranında yazışma, bekleme sayacı, okunmamış rozeti ve kombin kartı yoktur.
- Öğrenci sınıf arkadaşının profilini açar: ad, avatar, takılı eşyalar. Yıldız ve puan görünmez. Profil açma `student_activity` ile `profile` olayı olarak kaydedilir. Arkadaş aynı sınıfta değilse `ARKADAS_YOK`.
- Öğretmenin öğrenci önizlemesi de aynı profilleri gösterir; kayıt yazmaz.

## Hesap hareketleri

- `teacher_activity(p_class_id, p_student_id, p_peer_id, p_category, p_from, p_until, p_before)` yalnızca oturum açmış sınıf sahibi öğretmene açıktır. Zaman aralığı başlangıcı dahil, bitişi hariçtir. Hesap seçilince gönderen veya alıcı olduğu satırlar, ikinci hesap da seçilince aralarındaki işlemler gelir. Sayfalar yeni tarihten eskiye 50 satır döner. Devam etmek için son satırın `cursor` değeri kullanılır. Bu değer zaman ve kayıt kimliğini içerir. Sınırdaki satır silinse bile devam sayfası açılır. `failures` hatalı ve kilitli denemeleri getirir. `correspondence` boş döner. Sohbet olayları (`message_sent`, `message_read`, `conversation`) hiçbir kategoride gelmez; profil ziyaretleri `messages` kategorisinde kalır. Yalnız diğer taraf seçilirse tek kişilik işlemler listelenmez.
- Giriş, ilk şifre belirleme, hatalı veya kilitli giriş, oturum kapatma, şifre sıfırlama, profil açma, satın alma, görünüm değiştirme ve teslim gibi olaylar veritabanındaki işlemlerle ilişkilidir. Giriş satırı hedef hesabı ve sonucu gösterir. Yanlış denemeyi kimin yaptığı bilinemez. Denenen rakamlar, parolalar ve oturum anahtarları günlüğe yazılmaz.
- `student_activity(p_token, p_kind, p_detail, p_peer_id, p_event_id)` yalnız belirlenen ekran olaylarını alır. Hesap oturumdan belirlenir. Bu olaylar arkadaş profilini açma, soru görüntüleme, seçenek seçme, ses veya fotoğraf hazırlama, dükkân ve avatar etkileşimleri gibi hareketleri kapsar. Uygulama bildirimi sunucudaki satın alma, teslim veya girişin kanıtı olarak kullanılmaz. Ham tuşlar ve medya kaydedilmez. `conversation` türü `ETKINLIK_GECERSIZ` verir. Geçici bağlantı sorunlarında aynı olay kimliğiyle en fazla beş kez yeniden denenir. Olay sunucuya ulaştığı anda tarihlenir. Uzun kesintide, sayfa kapanırsa veya oturum iptal olursa liste eksik kalabilir.
- Hareketler 30 gün görünür, eski kayıtlar temizlik işiyle silinir (işler 0046'da aynen çalışır).
- 0046 eski mesaj satırlarını silmez, yalnız erişim yollarını kaldırır. Satırlar hiçbir ekranda görünmez; 30 günlük temizlik onları da kaldırır.

## Gönderilmemiş ödev yanıtları

- `save_homework_progress(p_token, p_assignment_id, p_changes)` yalnız açık ödevde geçerli öğrenci oturumunu kabul eder. Soru kimliği başına seçenek indeksi, açık yanıt metni veya tamamlanmamış bir açık yanıt için `{"partial":"…"}` gönderilir. JSON `null` yalnızca ilgili yanıtı kaldırır. Fonksiyon öğrenciye kayıt veya anahtar döndürmez.
- `teacher_homework_progress(p_assignment_id)` yalnız ödevin sahibi olan öğretmene aynı sınıf ve seviyedeki öğrencilerin `student_id`, `answers`, `updated_at` alanlarını döndürür. Taslaklar `odev_private.homework_drafts` içinde tutulur. Öğrenci ekranındaki geri yükleme cihazdan yapılır.
- Yıldızlar ve sınıf özeti yalnız teslimlerden hesaplanır. Teslim sırasında taslak silinir. Sonradan gelen taslak kaydı teslimin üzerine yazamaz. Önizlemede iki çağrı da yapılmaz.

## Eski sürümler (geçersiz, yalnız geçmiş)

- 0031–0041: sınıf mesajları, öğretmen onayı (0031–0034), onaysız iletim (0035), bekleme süresi (0040) ve kombin kartları (0041). 0046 ile kalktı.
- 0035–0045: 4 haneli veya boş PIN, ilk girişte öğrencinin kendi şifresini seçmesi. 0046 ile 5 haneli, sistemin verdiği şifre geldi. Şifresi boş ya da 4 haneli olan hesaplara yeni şifre atandı ve oturumları kapandı; geçerli 5 haneli şifresi olanlar değişmedi.

## 0048 · Arkadaş etkinliği ve Mangala

> Geçmiş sürüm. Bugünkü yıldız ve davet kuralları için 0051’e bakın.

Öğrencinin kendi oturumuyla çağrılan `student_social` yalnız kendi yıldız bakiyesini, katıldığı oyunu ve aynı sınıftaki diğer öğrencilerin yaklaşık son görülmesini döndürür. `touch` yalnızca son zamanı tutar. Görünür öğrenci ekranı açıldığında ve kullanılırken en çok dakikada bir güncellenir. Arka plan sorguları, öğretmen denemesi ve sayfada işlem yapmadan beklemek süreyi uzatmaz. Son beş dakika “Az önce”, ardından İstanbul takvimine göre “Bugün”, “Dün” ve “Daha önce” gösterilir. Kayıt yoksa zaman tahmini yapılmaz. Önceki öğretmen günlüğü bu amaçla kullanılmaz.

Aynı sınıfın iki oyuncusu arasında tek açık davet veya oyun olabilir. Davet beş dakika geçerlidir. Ret ve geri çekmeden sonra gönderen 30 saniye, aynı arkadaşa tekrar davet için iki dakika bekler. Kabulde yalnız davet edenden iki yıldız alınır. Mağaza ve oyun aynı bakiye kilidini kullanır. Harcamalar sınıf hedefini etkilemez. İptal, ret, davet zaman aşımı ve başarısız kabul ücretsizdir. Kazanana yıldız aktarılmaz.

[Türk Mangala kuralları](https://www.mangala.com.tr/mangala-nasil-oynanir) tek el olarak uygulanır. Başlangıç rastgele seçilir. İstemci kuyu numarası ve son gördüğü sürümü gönderir. Sunucu sıra, yetki, taş dağıtımı ve sonucu belirler. Altı kuyu ve bir hazine ile ilk taraf 0–6, ikinci taraf 7–13 aralığındadır. Pencere kapatılırsa maç sürer. Son hamleden 24 saat sonra maç kapanır. Vazgeçmek rakibe galibiyet verir. Biten maçın sonucu beş dakika gösterilir.

Yerel doğrulama için `node --test scripts/mangala-demo-test.mjs scripts/oturum-test.mjs` ve PostgreSQL araçları ile `bash scripts/pg-mangala-race.sh` kullanılır. Son komut kendi geçici kümesini kurar. 0048 sürümüne ait geçiş `supabase/migrations/0048_mangala.sql` dosyasındadır.

## 0049 · Mangala Ligi ve antrenman

> Geçmiş sürüm. 0051 ile lig ve haftalık ödül kaldırıldı. Yazılı antrenmanın yerini 28 Aralık’ta bilgisayarla maç aldı.

0048’deki kabul ücreti kalktı. Eski harcamalar saklanır. Yeni davet, kabul ve maç ücretsizdir. Oyuncudan oyuncuya yıldız aktarılmaz. Kimin başladığı, hamle sırası, tek el, bekleme ve süre kuralları aynıdır.

Hafta İstanbul saatiyle pazartesi 00.00’da başlar. Öğrencinin o hafta kendi sınıfına ait bir ortak ödev teslimi varsa sonraki ilk normal galibiyetinde 2 yıldız eklenir. Çevrimiçi, defter ve öğretmenin kaydettiği kâğıt teslimi geçerlidir. Bireysel çalışma veya taslak sayılmaz. Teslim öncesi galibiyete geriye dönük ödeme yoktur. Öğrenci ve hafta başına tek ödül, maç başına tek ödeme vardır. Harcanabilir bakiye artar, sınıf sandığı ilerlemez.

Tamamlanmış maçlarda iki oyuncunun da o haftaki en yüksek hazine sayısı tutulur. Beraberlik puan tablosuna girer. Vazgeçme ve süre aşımında skor veya ödül verilmez. Eşit sayılar aynı sırayı paylaşır. Öğrenci sınıf değiştirdiğinde önceki skoru temizlenir, eski ödül ve haftalık sınır korunur. Öğretmen önizlemesinde canlı oyun çağrısı yapılmaz.

Öğrenci oturumuyla çağrılan `student_social` içinde `league.week` haftanın ilk gününü, `league.scores` sınıf içindeki kimlik ve rekorları, `league.reward` yalnız oturum sahibinin durumunu döndürür. `homework` teslim bekler, `ready` galibiyet bekler, `earned` ödülün verildiğini belirtir. `game.rewarded` sadece o maçta ödül alanın ekranında doğrudur.

Tek kişilik antrenman gerçek taş dağıtma kuralını uygular. Puansız denemeden sonra hazineye ulaşma, çift sayıyla alma ve boş kuyuya düşme görevleri gelir. Yalnız ilk denemede yapılan doğru hamle puan getirir. Antrenman skoru cihazda oturum boyunca gösterilir, sınıf sıralamasına ve yıldızlara yazılmaz.

0048 üzerine `supabase/migrations/0049_mangala_ligi.sql` uygulanır. Yerel denetim için `bash scripts/pg-mangala-race.sh` ve `node --test scripts/{mangala-demo,mangala-practice,oturum,planli-odev}-test.mjs` kullanılır.

## 0051 · İki yıldızlı Mangala

Yeni maçlar aynı sınıftan iki öğrenci arasında oynanır. Davet göndermek için en az 2 kullanılabilir yıldız gerekir. Gönderme, geri çekme, ret veya davetin 5 dakikada kapanması yıldız eksiltmez. Kabulde iki oyuncunun bakiyesi yeniden kontrol edilir. İkisinin de 2 yıldızı ayrılır. Maç bitene kadar dükkân bu yıldızları harcayamaz.

Kazanan kendi yıldızlarını geri alır, kaybedenden 2 yıldız kazanır. Örneğin 5’er yıldızla başlayanların maç sırasında 3’er kullanılabilir yıldızı kalır. Kazanan 7, kaybeden 3 yıldızla bitirir. Onaylayarak vazgeçen kaybeder. Tahtayı kapatmak maçı bitirmez. Beraberlikte veya son hamleden itibaren 24 saat dolunca iki tarafın ayrılan yıldızları serbest kalır. Maç sırasında öğretmenin geri aldığı bir ödül veya kaldırdığı teslim nedeniyle kaybedende 2 yıldız kalmamışsa sonuç gösterilir ve borç yazılmaz. Kazananın kendi kaynağının kalkması aktarımı engellemez.

Maçların ödev koşulu, lig kaydı, haftalık sınırı veya sınıf sandığına etkisi yoktur. Önceki ücretler ve daha önce verilmiş ödüller bakiyede kalır. Eski maçlar başladıkları koşullarla biter ve yıldız değiştirmez. Eski davet için yenisi gerekir. Bilgisayarla maç ücretsizdir.

### 28 Aralık · Bilgisayarla oyun ve taş hareketleri

Bilgisayarla oyunda çocuk başlar. İki taraf da aynı dağıtım, tekrar oynama, yakalama ve bitiş kurallarına uyar. Maç pencere kapatılınca biter. Hesaba, yıldızlara ve ödeve yazılmaz. Arkadaş maçı kapatılıp yeniden açılabilir.
Tahta her hamleyi taşların sırayla bırakılması ve kazanılanların kaleye taşınmasıyla gösterir. Arkadaş maçında sunucu sonucu esastır. Öğrencinin seçtiği kuyu yalnız başarılı yanıtta, aynı oyun ve bir sonraki sürüm için kullanılır. Aynı yanıtta birden fazla hamle gelirse en fazla üç hamle geriye bakılır. Birkaç sıra mümkünse ve her birinde aynı taş aktarımları yapılıyorsa bunlar kurala uygun bir sırada gösterilir. Taşların hangi kuyudan nereye geçtiği kesinleşmiyorsa veya üçten fazla hamle birikmişse son doğrulanmış konuma geçilir.

`supabase/migrations/0051_mangala_yildiz.sql` 0049 üzerine uygulanır. Güncel istemci `student_social` çağrılarında `state2`, `invite2`, `accept2` gibi sürümlü eylemler kullanır. `game.stake` yeni maçta 2, yıldız değiştirmeyen maçta 0’dır. Sadece `state2`, öğrencinin süresi dolan yıldızlı son tahtası hâlâ kayıtlıysa `expired_game` ile kimliğini döndürür. İade bu bildirim okunmasa da geçerlidir. Önceki istemci yıldızlı maç başlatamaz ve oynayamaz.

Sıralı öğrenci kilitleri, kabul ve sonuç anında bakiye denetimi ve aynı işlemde iki ters hareket kullanılır. `odev_private.mangala_transfers` tablosu maç başına en fazla bir kazanç ve bir kayıp kabul eder. Tablo ve özel bakiye işlevleri istemciye kapalıdır. Tahta silinse de kazanılan veya kaybedilen yıldızlar korunur. Deneme verisi bir kez `odevrotasi_demo_v2` anahtarına taşınır. Web Locks destekleyen tarayıcılarda deneme sekmeleri aynı yazma kilidini paylaşır.

Doğrulama için geçici PostgreSQL kümesinde `bash scripts/pg-mangala-race.sh` ve arayüz için `node --test scripts/{mangala-demo,mangala-practice,oturum,planli-odev}-test.mjs` çalıştırılır.

## Aynı atamada düzeltilmiş sorular · 27 Aralık

0053 kurulumu kendiliğinden ödev yayımlamaz. Yetkili sürüm geçişinde öğrenci satırları önce sabit sırada kilitlenir, sonra hedef atamalar kilitlenir. Mevcut teslim ve taslak sahipleri yalnız özel şemada ilk sürüme bağlanır. Atama kimliği, takvim, yanıtlar, bakiye ve oyun puanları korunur. İlk sorular öğretmene açık `previous_questions` alanında durur. Yeni soruların kimlikleri `r2-q1` ile `r2-q40` arasındadır. Öğretmen sonuçları ve soru oranları sürüme göre ayrıdır.

Etkin ödevde yeni kaydı bulunmayan çocuk, aynı cihazdaki çevrimdışı ilk taslağına devam edebilir. Öğrencinin gördüğü soru alanları her iki sürümde kimlik, tür, metin ve seçeneklerle sınırlıdır. Sunucu ilk geçerli kayıtta doğru sürümü kullanır. Yeni taslağın üzerine eski sekmeden kayıt yapılamaz. İki paket aynı atama ve tek teslim kuralını paylaşır. Buzda Gol için iki paket imzası da geçerlidir. 4. sınıfın grafik turunda dört seçenek vardır.

### 29 Aralık · Çarpma Kupası (0054)

Ödevden bağımsız olarak 4. sınıfın ana sayfasında açılır. Sıralamaya bakmak süreyi başlatmaz. Öğretmen panelinde `#/ogretmen/carpma` aynı sınıfın sıralamasını ve canlı listeye yazmayan örnek yarışı açar. İlk üç sıranın güncel karşılığı 6, 4 ve 2 yıldızdır. Sonraki sıralar 0 yıldız gösterir. Eşit sıradakiler aynı sayıyı görür. Yarışma yıldız bakiyesini değiştirmez.

- Öğrenci oturumuyla `multiplication_race(p_token, p_action, p_answers)` çağrılır. `read` ve `start` boş dizi alır. Yalnız ilk başlatma zaman kaydeder ve 20 işlemi karıştırır. `save` en fazla 20 tam sayıdan oluşan diziyi alır. Kaydedilen bölüm değiştirilemez. Aynı isteği tekrarlamak yeni hak vermez.
- Sunucu 20. yanıt ulaştığında ya da 300 saniye dolduğunda sonucu belirler. Süre sonuna kadar ulaşan yanıtlar geçerlidir. Kesintide sekmedeki cevaplar süre dolmadan tekrar gönderilir. Sıralama önce doğru sayısı, sonra geçen tam saniye üzerinden yapılır. Geçen süre yukarı yuvarlanır. Eşit sonuçlar aynı sırayı alır. Puan, doğru sayısının 1.000 katı ile kalan tam saniyenin toplamıdır.
- Öğretmen `teacher_multiplication_ranks(p_class_code)` ile yalnız kendi sınıfını görür. İki liste de bitirenlerin görünen adı, doğru sayısı, süre, puan ve sırasını verir. Öğrencide kendi satırı işaretlidir. Diğer öğrencilerin yanıtları veya hesap kimlikleri dönmez.
- Yapay veriyle `node --test scripts/carpma-test.mjs` ve `bash scripts/pg-carpma-test.sh` kullanılır. İkinci komut yalnız geçici PostgreSQL kümesi açar.

### 29 Aralık · Deneme hesapları (0055)

- Deneme hesapları yalnız sunucuda öğrenci kimliğiyle tanımlanır. Ad benzerliği yetki vermez. Kurulum için pgcrypto, extensions şemasında olmalıdır. Deneme girişi için gereken bcrypt özeti yönetici tarafından özel tabloya eklenir. Kurulum dosyasında gerçek hesap bilgileri bulunmaz.
- `roster` yalnızca `is_test` işaretini ekler. `student_login` normal öğrenciye beş rakamla oturum verir. Deneme profilinde dört rakamı doğrular, oturum açmadan yalnız o hesabın görünümü ile kendi eşyalarını `test_profile` içinde döndürür. Öğretmenin giriş geçmişi, deneme sınırı ve kilit devam eder. Eski oturumlar kapanır. Genel şifre sıfırlama deneme profiline uygulanmaz.
- Her iki sınıftaki deneme hesabında ve öğretmenin bu hesaplarla açtığı öğrenci önizlemesinde “Testi fulle” yerel turu 20/20 tamamlar. Kapatıp açınca aynı sayfada sonuç görülebilir. Çıkışta ve sayfa yenilenince deneme sona erer. Kayıtlı sınıf sıralaması, yıldız bakiyesi ve ödev teslimleri etkilenmez.
- `bash scripts/pg-deneme-test.sh` geçici PostgreSQL kümesinde çalışır. `node --test scripts/carpma-test.mjs scripts/carpma-odul-test.mjs` deneme ve ödül kurallarını sınar.

### 29 Aralık · Öğretmene özel oyuncu girişi (0056)

Bu sürüm 0055’in giriş ve liste kurallarını değiştirir. Gerçek öğrenci girişi beş haneli şifreyle sürer. Özel oyuncular öğrenci seçiminde, arkadaşlarda, etkinlikte, davetlerde, sınıf toplamlarında ve yarışma sıralamalarında yer almaz. Eski kimlikle öğrenci girişi de açılamaz.

- Öğretmen panelinde **Oyuncu girişi** bağlantısı `#/ogretmen/oyuncu` sayfasını açar. Yalnız sınıf sahibi `teacher_test_profiles` ile oyuncuları görür. `teacher_test_login` ayrıca dört haneli şifreyi doğrular. Genel öğrenci önizlemesi bu kimlikleri açamaz. Öğretmenin giriş geçmişi korunur.
- Oyuncu, ödevleri ve arkadaşları giriş anındaki hâlleriyle görür. Ödev, alışveriş ve maç denemeleri diğer oyunculara ulaşmaz. Mangala bilgisayarla oynanır. Çıkış veya sayfa yenileme yerel denemeyi bitirir.
- “Testi fulle” sadece özel oyuncuda yerel turu tamamlar. Sınıfın güncel Çarpma Kupası sıralaması öğretmen yetkisiyle okunur. Sonucun olası sırası ve yıldız karşılığı ayrı gösterilir. Gerçek yarışma hakkı kullanılmaz, yıldızlar değişmez.
- `bash scripts/pg-oyuncu-test.sh` iki kurulum biçiminde yetki, PIN, görünürlük ve ödül akışlarını, `bash scripts/pg-deneme-test.sh` ise önceki geçişin kendi sözleşmesini sınar.

### 1 Ocak 2027 · Güncel sınıf sıralaması (0058)

Bu sürüm 0052, 0054 ve 0056’daki eski kupa girişlerinin yerini alır. Öğretmen panelindeki [Sıralama](https://supgame.github.io/odev-rotasi/#/ogretmen/siralama) ve öğrenci kartı aynı şube ve sınıf düzeyinin son açılan kupasına bakar. Eski öğretmen bağlantısı da bu sekmeyi açar. Sıradan bir ödev ya da zamanı gelmemiş bir kupa sıralamayı değiştirmez. Son kupa kapanınca sonuçlar görünür kalır. Bir sonraki kupa açıldığında puanı olmasa bile önceki listeden kimse taşınmaz.

- Öğrenci yalnız kendi sınıfını görür. Ödev tesliminden önce sıralamayı görebilir. Giriş hakkı yalnız kupanın kendi teslimine göre belirlenir. Kış Rotası’nda önce puansız ısınma ve Kızak Postası, sonra Bilgi Kupası gelir. Öğretmen denemesi gerçek puan yazmaz. İki sınıfta da en iyi puan esas alınır, eşit puanlara aynı sıra verilir.
- Altı soruluk sonraki kupayı ödevin ilk tesliminden önce özel şemadaki `cup_events` tablosuna ekle. Ödev kimliği, düzeyi, başlığı, öğrenciye görünen soruların sıralı imzası, seçenek sayıları ve anahtar gerekir. Aynı paket yeni kimlikle açılabilir. Farklı oyun içeriği kendi öğrenci uygulamasını gerektirir. Bir düzey için iki ortak ödevi aynı tarihe açma. Yalnız bir ortak ödev ekranda yer alır.
- Çarpma ve Buzda Gol oyunlarına ve tablolarına eski istemcilerin erişimi kapalıdır. Buzda Gol yıldızları mevcut bakiye hesabında korunur. Çarpma Kupası önce doğru sayısına, sonra kısa süreye göre 6, 4 ve 2 yıldız kazandırır. Eşit sıra ortak ödül alır. Deneme hesapları dışarıda kalır. Yetkili yönetici yalnız doğrulanmış şube için `odev_private.settle_multiplication(uuid)` çağırır. Kapanış kaydı tekrar ödemeyi engeller. Kurulum kendi başına ödeme yapmaz.
- Denetim için `bash scripts/pg-kis-kupasi-test.sh` iki kurulum yolunu, erişim sınırlarını ve eşzamanlı işlemleri sınar. Eski yarışma testleri, o yarışmalar henüz açıkken geçerli olan sözleşmeleri kendi sürümünde sınar.

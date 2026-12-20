# Ödev Rotası — veri ve RPC sözleşmesi (MVP)

Köy okulu, birleştirilmiş 3. ve 4. sınıf, ~10-20 öğrenci. Hafta sonu tekrar ödevi.
Tek sabit link (WhatsApp grubuna sabitlenir). Cuma öğretmen seti yükler, link o setin açık olduğu sürede onu gösterir.

## İlkeler
- Gerçek isim, fotoğraf, veli telefonu tutulmaz. Öğrenci `display_name` (ör. "Kaplan Ali" ya da sadece "Ali K.") ve kendi avatarıyla görünür.
- Öğrencinin şifresi 4 haneli PIN. Öğretmen panelinde görünür (kullanıcı kararı), sıfırlanabilir. Bu yüzden düz metin tutulur; şifre yalnız bu uygulamaya ait.
- Puanlama sunucuda. Cevap anahtarı öğrenciye giden veride YOK.
- Öğrenciler birbirinin puanını/yıldızını GÖRMEZ. Birbirinin avatarını ve taktığı aksesuarı görür. Sınıfın ortak yıldız hedefi görünür.
- Yıldız: set tamamlama = 10, her doğru = +1. Bir set için yıldız yalnız ilk gönderimde verilir. Kâğıttan çözen öğrenciye öğretmen elle aynı yıldızı ekleyebilir.

## Tablolar
- `classes(id uuid, name text, code text unique, teacher_id uuid -> auth.users, goal_target int default 300, goal_reward text)`
- `students(id uuid, class_id, display_name text, animal text, grade int check 3|4, pin text null, stars_bonus int default 0, equipped jsonb default '{}', gender text null check 'kiz'|'erkek', created_at)`
  - `gender` (0015) yalnız dükkândaki öneri sırasını etkiler. Her öğrenci aynı yüz, ten, saç ve mavi tişörtle başlar. Başlangıç saçı takılı bir ürün sayılmaz. Saçını değiştiren öğrenci ilk modeli yeniden seçmek için 5 yıldız öder. Eşya kilitlemez, değişince alımlar ve takılılar korunur. Öğrenci ilk girişte (PIN'i yeni seçtiyse) iki kartla seçer; öğretmen ekleme sırasında ya da listeden değiştirir.
  - `pin` null ise öğrenci ilk girişte kendi PIN'ini koyar.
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
   - pin null ise p_pin'i (4 hane) kaydeder ve girer.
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
- `teacher_reset_pin(p_student_id)` her oturumu ve başarısız giriş sayacını kapatır. Süresi dolmamış bir yazışma varsa sistem eski şifreden farklı dört rakam belirler. Öğretmen yeni şifreyi öğrenciye özel olarak iletir. Yazışma yoksa öğrenci şifresini bir sonraki girişte kendisi seçer.
- `teacher_student_preview(p_class_id, p_student_id)` oturum açmış sınıf sahibine, seçilen öğrenci o sınıftaysa `{ home, tasks, practice }` döndürür. `home` öğrenci ekranıyla aynı takvimi ve cevap anahtarı çıkarılmış soruları kullanır. Geçmişte yalnız seçilen sınıftaki teslimler görünür. `tasks` seçilen öğrenciye atanmış, süresi dolmamış bireysel ödevlerdir. `practice` açık ortak ödevi, açık ödev yoksa en yakın planlı ortak ödevi cevap anahtarıyla verir. İkisi de yoksa `null` döner. Bu okuma öğrenci oturumu açmaz, PIN veya oturum anahtarı döndürmez, mesaj veya medya yüklemez ve hiçbir öğrenci kaydını değiştirmez.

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

## Sınıf içi mesajlar

- `student_send_outfit(p_token, p_peer_id, p_client_id, p_outfit)` dükkân aynasındaki görünümü bir sohbet kartı olarak iletir. `p_outfit` katalogdaki yuva adlarını o yuvanın ürün kimliğiyle eşleyen, boş olmayan bir JSON nesnesidir. Bilinmeyen veya yanlış yuvadaki ürün `KOMBIN_GECERSIZ` hatası verir.
- Kartlar aynı sohbetin alıcı, süre, okundu, tekrar ve gönderim sınırlarını kullanır. Yalnız kartta `outfit` gelir. `text` alanı öğretmen ve eski istemciler için gönderim anındaki ürün adlarını içerir. Öğretmenin öğrenci denemesinde tüm kartlar o geçici kopyada kalır.
- Göndermek ve denemek için ürün sahipliği aranmaz. Kart, arkadaşın sonradan yaptığı değişikliklerden etkilenmez. Deneme alıcının yüzünü ve tenini korur. Satın alma ve kalıcı takma ayrı işlemlerdir.

- `student_message_counts(p_token)`, `student_messages(p_token, p_peer_id)` ve `student_read_messages(p_token, p_peer_id, p_ids)` yalnız oturum sahibinin kendi sınıfı içindeki konuşmaları işler. Konuşma en çok 50 kayıt döndürür. Okunmamışlar önce seçilir, mesajlar zaman sırasıyla gösterilir.
- `student_send_message(p_token, p_peer_id, p_client_id, p_note, p_text)` hazır not veya serbest metin alır. İki tür de öğretmen müdahalesi olmadan hemen iletilir. Alıcının aynı sınıfta olması ve ilk girişini yapmış olması gerekir. Paragraflar korunur. İstek başına en çok 65.536 UTF-8 baytı kabul edilir. Büyük mesaj kesilmeden reddedilir.
- 0040 ile dakika ve gün başına mesaj kotası ve aynı hazır notun tekrarına ilişkin sınır kalkar. Her sohbette ilk mesaj hemen gider. Aynı kişinin art arda iletilen mesajlarından sonra bekleme 2, 4, 6 saniye şeklinde artar ve 20 saniyede kalır. Yanıt gelince ya da son mesajdan itibaren 60 saniye geçince seri sıfırlanır. Başka bir sohbetin süresi etkilenmez.
- `student_messages_with_wait(p_token, p_peer_id)` eski konuşma listesini `messages`, kalan milisaniyeyi `wait_ms` alanında verir. Hem sorgu hem gönderim yanıtı, süreyle birlikte beklemeyi başlatan mesajın `wait_message_id` değerini döndürür. Bekleme yoksa bu değer `null` olur. Okunmamış mesajlar listeyi doldurabileceğinden sayaç kimliği son görünen satırdan alınmaz. Aynı gönderim kimliğiyle aynı isteğin tekrarı yeni mesaj veya ek bekleme yaratmaz. Süre dolmadan farklı bir gönderim denenirse sunucu `MESAJ_BEKLE:<kalan milisaniye>` hatası döndürür.
- Öğrenci mesajını yazmaya devam eder. Kalan saniye görünürken gönderme düğmesi, Enter ile gönderim ve hazır not gönderimi bekler. Süre bitince gönderim yeniden açılır. Taslak kendiliğinden gönderilmez.
- Ekranda mesajın altındaki tarih görünürken, konuşma açık ve sekme öndeyken okundu bilgisi güncellenir. Böylece ekranı aşan paragraf, sonuna gelindiğinde okundu olabilir. Öğretmenin hareket geçmişine bakması öğrencinin rozetini değiştirmez.

## Hesap hareketleri

- `teacher_activity(p_class_id, p_student_id, p_peer_id, p_category, p_from, p_until, p_before)` yalnızca oturum açmış sınıf sahibi öğretmene açıktır. Zaman aralığı başlangıcı dahil, bitişi hariçtir. Hesap seçilince gönderen veya alıcı olduğu satırlar, ikinci hesap da seçilince aralarındaki işlemler gelir. Sayfalar yeni tarihten eskiye 50 satır döner. Devam etmek için son satırın `cursor` değeri kullanılır. Bu değer zaman ve kayıt kimliğini içerir. Sınırdaki satır silinse bile devam sayfası açılır. `correspondence` mesajları tek satırda okuma bilgisiyle, `failures` hatalı ve kilitli denemeleri getirir. Yalnız diğer taraf seçilirse tek kişilik işlemler listelenmez.
- Giriş, ilk şifre belirleme, hatalı veya kilitli giriş, oturum kapatma, şifre sıfırlama, mesaj gönderme ve okuma, satın alma, görünüm değiştirme ve teslim gibi olaylar veritabanındaki işlemlerle ilişkilidir. Giriş satırı hedef hesabı ve sonucu gösterir. Yanlış denemeyi kimin yaptığı bilinemez. Denenen rakamlar, parolalar ve oturum anahtarları günlüğe yazılmaz.
- `student_activity(p_token, p_kind, p_detail, p_peer_id, p_event_id)` yalnız belirlenen ekran olaylarını alır. Hesap oturumdan belirlenir. Bu olaylar profili ve konuşmayı açma, soru görüntüleme, seçenek seçme, ses veya fotoğraf hazırlama, dükkân ve avatar etkileşimleri gibi hareketleri kapsar. Uygulama bildirimi sunucudaki satın alma, teslim veya girişin kanıtı olarak kullanılmaz. Ham tuşlar, yazışma taslakları ve medya kaydedilmez. Geçici bağlantı sorunlarında aynı olay kimliğiyle en fazla beş kez yeniden denenir. Olay sunucuya ulaştığı anda tarihlenir. Uzun kesintide, sayfa kapanırsa veya oturum iptal olursa liste eksik kalabilir.
- Mesajlar ve hareketler ayrı ayrı 30 gün görünür. Eski bir mesajın içeriği silindiğinde daha yakın tarihli okuma hareketinde yalnız taraflar ve zaman kalır. Öğrenci hesabı silinirse etkin konuşmalar iki taraftan ve öğretmen ekranından silinir. Diğer hareketler kendi süreleri dolunca kaldırılır. Daha önce silinen olaylar ve sunucuya hiç ulaşmamış denemeler sonradan oluşturulmaz. 0035 geçişinde yalnız süresi dolmamış, iki tarafı hâlâ aynı sınıfta ve alıcısı şifre oluşturmuş bekleyen yazılar iletilir. Reddedilmiş yazılar alıcıya açılmaz. Onay kuyruğu ve karar işlevleri kaldırılır.

## Gönderilmemiş ödev yanıtları

- `save_homework_progress(p_token, p_assignment_id, p_changes)` yalnız açık ödevde geçerli öğrenci oturumunu kabul eder. Soru kimliği başına seçenek indeksi, açık yanıt metni veya tamamlanmamış bir açık yanıt için `{"partial":"…"}` gönderilir. JSON `null` yalnızca ilgili yanıtı kaldırır. Fonksiyon öğrenciye kayıt veya anahtar döndürmez.
- `teacher_homework_progress(p_assignment_id)` yalnız ödevin sahibi olan öğretmene aynı sınıf ve seviyedeki öğrencilerin `student_id`, `answers`, `updated_at` alanlarını döndürür. Taslaklar `odev_private.homework_drafts` içinde tutulur. Öğrenci ekranındaki geri yükleme cihazdan yapılır.
- Yıldızlar ve sınıf özeti yalnız teslimlerden hesaplanır. Teslim sırasında taslak silinir. Sonradan gelen taslak kaydı teslimin üzerine yazamaz. Önizlemede iki çağrı da yapılmaz.

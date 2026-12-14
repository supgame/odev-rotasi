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

# Hayvan partisi 3

- Aslan yavrusu V2 kucak katmanlarında, çocuğun önkolunun arkasında. Dokununca ağzını açıp “Rrr!” der.
- Tay ve unicorn Akış T’nin uzanan koluna burunlarını yaslar. Tay başını ve yelesini sallar, “Hiii!” der. Unicorn’un altın boynuzundan yıldızlar çıkar ve “Pırıl!” görünür.
- T-Rex önce uzanan ele çak yapar, sonra kuyruğunu sallayarak sıçrar. Sıçrama karesinde pati elden ayrılır. Tepki yazısı “Raawr!”.
- Kuromi uzanan eli tutar, göz kırpıp kuyruğunu sallar ve “Hihi!” der. Siyah başlık, pembe kafatası ve kanat-kuyruk ayrıntıları kendi çizimimizdir.
- Dört uzanma sahnesi ortak çocuk kutusunu kullanır. Kolu, hayvanı ve dokunma alanını saç ve dış kenar payı için sahneyle birlikte alt orta etrafında %10 küçülttüm. Kıyafetin gövde ve kol katmanları Akış T’den gelir.
- Kayıtlı poz önceliklidir. Poz kaydı ve Elimde eşyası boşken birincil etkileşim açılır. Kayıtlı Yanımda pozundan dört uzanma sahnesinin varsayılanına dükkândan dönülebilir. Hareket azaltmada başlangıç karesi ve tepki yazısı görünür.

## Dosyalar

- Ana PNG’ler ve paketleme `../avatar_uretim/kaynak/v2/` ve `../avatar_uretim/v2_hayvan_parti3.py` altında. İstemler, deneme sayıları ve süreler `../avatar_uretim/NOTLAR.md` içinde.
- Kartlar `public/av/pet/`, sahne ve tepki katmanları `public/av/pose/v2/` altında. Katalog ve `supabase/migrations/0017_kuromi.sql` Kuromi’yi 80 yıldızla ekler.
- Üretim katmanlarını çıkarmak için `node gelistirme/hayvan_parti/kontrol_parti3_export.mjs`, tabakaları kurmak için `PYTHONDONTWRITEBYTECODE=1 python gelistirme/hayvan_parti/kontrol_parti3.py`.

## Doğrulama ve kalan

- Her tür için 14 kıyafet ve 18 ten/saç/şapka birleşimi görsel olarak incelendi. Üretim CSS kırpımı 240 px ana kartta ve 160 px aynada, dükkân çizimleri 80 px’de denetlendi. Aslan mevcut V2 kucak pozunun baş hizasını kullanır.
- 128 başlangıç birleşiminin tamamında alfa örtüşmesi var. Tepki kareleri de dahil 384 ölçümün 352’sinde temas var. Kalan 32 ölçüm T-Rex’in havaya sıçradığı kareye ait. Ayrıntılar `kontrol3/temas_olcumu.json` içinde.
- TypeScript kontrolleri, boş Supabase değişkenleriyle Vite üretim derlemesi ve `git diff --check` geçti. Vite, briefteki `runner` yükleyicisi için kullanımdan kaldırma uyarısı verdi.
- Telefon boyu canlı görünüm, dokunma ve hareket azaltma kontrolü orkestratöre kaldı. Kuromi migration’ı canlıya uygulanmadı.

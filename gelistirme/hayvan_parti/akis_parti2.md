# Hayvan partisi 2

- Köpek otururken patisini uzanan ele veriyor. Pati elin üstünde, kısa ve uzun kollarda Akış T'nin kıyafete özgü katmanları kullanılıyor. Dokununca başını yana eğiyor, kuyruğu sallanıyor ve “Hav!” görünüyor. Eski ve V2 kucak çizimlerinde de aynı köpek karakteri var.
- Papağan omuza konuyor. Küçük panoda gagası ve gövdesi yüze yakın açık alanda okunuyor, pençeleri ise kıyafetin üzerinde görülüyor. Parmak pozu alttaki el ve önkol için de alan gerektireceği için omuzu seçtim. Pençe yerleşimi çocuk kutusuyla birlikte ölçekleniyor. Dokununca kanat çırpıyor ve “Merhaba!” görünüyor.
- Yavru fil hortumunu uzanan ele değdiriyor. Çocuk biraz sola ve aşağı yerleşti, filin gövdesi ile dört ayağı çerçeveye sığdı. Dokununca hortumunu kaldırıyor ve “Pırrt!” görünüyor.
- Geçerli kayıtlı poz öncelikli. Pozsuz ve Elimde boşken üç türün etkileşimi açılıyor. Elimde doluyken varsayılan Yanımda. Filde kayıtlı Yanımda kart çizimini gösteriyor. Dükkânda filin Yanımda seçimini kaldırıp varsayılan duruşuna dönmek mümkün. Köpeğin mevcut Yanımda kimliği temas sahnesini karşılıyor. Hareket azaltma açıkken tepki yazısı gösteriliyor ve tepki karesi sabit kalıyor.

## Dosyalar

- Ana PNG'ler ve paketleme `../avatar_uretim/kaynak/v2/` ve `../avatar_uretim/v2_hayvan_parti2.py`. İstem ve süreler `../avatar_uretim/NOTLAR.md` içinde.
- Kartlar `public/av/pet/` altında. Pozlar ve tepki tanımları `public/av/pose/v2/` altında. Eski köpek kucağı `public/av/pose/dog-cradle.webp`, Akış T temas hayvanı `public/av/pose/hero/dog-side-pet.webp`.
- Denetim tablaları `kontrol2/` altında. Üretim katmanlarını çıkarmak için `node gelistirme/hayvan_parti/kontrol_parti2_export.mjs`, tablaları kurmak için `PYTHONDONTWRITEBYTECODE=1 python gelistirme/hayvan_parti/kontrol_parti2.py`.

## Doğrulama ve kalan

- Üretim katmanlarıyla 42 kıyafet ve 54 görünüm birleşimi incelendi. Görünüm kapsamı her türde 5 ten × 3 saç, afro, bere ve kep. 80 px kartlar, eski/yeni sahneler, eski ve V2 köpek kucağı ile tepki kareleri karşılaştırıldı. Köpek ve filin 64 birleşiminde hayvan ile el arasında alfa örtüşmesi ölçüldü.
- `npx tsc --noEmit`, uygulama ve Node TypeScript kontrolleri ve `git diff --check` geçti. Vite'ın varsayılan yükleyicisi salt okunur `node_modules/.vite-temp` yolunda durdu. Parti 1'deki `--configLoader runner` ile boş Supabase değişkenleri altında üretim derlemesi geçti. Vite, bu yükleyici için kullanımdan kaldırma uyarısı verdi.
- Tarayıcıda telefon boyu, dokunma ve hareket azaltma ayarının çalışırken kontrolü orkestratöre kaldı. Pillow tablaları üretim katmanlarını yeniden birleştirir.

# Hayvan partisi 1

- Civciv ve tavşanın v2 çizimlerinden dükkân kartları üretildi. Tavşanın Yanımda temasındaki hayvan katmanı da aynı çizimden. Civcivin normal Yanımda seçeneği mevcut v2 avuç çizimini kullanıyor.
- Kedi, panda ve kapibaranın kanonik çizimleri 14 kıyafetin kucak gövdesi ve önkol katmanıyla çalışıyor. Her türün kutusu ve tepkisi farklı. Kedi gözü kısıp başını sürtüyor, panda kulağını oynatıyor, kapibara yavaşça göz kırpıyor ve portakal sallanıyor.
- Bu üç türde poz seçimi yoksa kucak kullanılıyor. Elimde takılıysa varsayılan Yanımda kalıyor. Geçerli kayıtlı poz öncelikli.
- Kedi Yanımda temasında yeni karakter eski hayvan katmanının yerini aldı. Akış T kol, el, manşet ve maskeleri aynı. Yanımda temasında dokunma yanıtı var, kedinin yerleşimi sabit.
- Kapibara kataloğa 80 yıldızla eklendi. `supabase/migrations/0016_kapibara.sql` yalnız `pet_capybara` satırını ekliyor.

## Dosyalar

- Üretim asılları ve paketleme `gelistirme/avatar_uretim/kaynak/v2/` ve `gelistirme/avatar_uretim/v2_hayvan_parti1.py`.
- Kartlar `public/av/pet/`. Poz katmanları ve kayıt `public/av/pose/v2/`. Kedinin eski kucak çizimi `public/av/pose/cat-cradle.webp`, temas hayvanı `public/av/pose/hero/cat-side-pet.webp`.
- Görsel tabakalar `kontrol1/`. Üretim istemleri ve deneme bilgileri `../avatar_uretim/NOTLAR.md`.

## Doğrulama ve kalan

- `npx tsc --noEmit`, `npx tsc -p tsconfig.app.json --noEmit` ve briefteki Vite derlemesi geçti. Vite, istenen `runner` seçeneğinin kaldırılacağını bildirdi.
- Telefon boyunda tarayıcı denetimi, gerçek dokunma ve azaltılmış hareket davranışının çalışırken doğrulanması orkestratöre kaldı. SQL canlıya uygulanmadı.
- Vite'ın ağ dinlemeyen SSR yükleyicisiyle 42 kucak birleşiminde üretim katman sırası ve tepki verisi doğrulandı. Ayrıca kayıtlı poz, Elimde seçimi, Akış T kısa kol eli, civciv/tavşan tepkileri ve Kapibara katalog yolu sınandı.
- Pillow ile 42 kıyafet ve 45 ten/saç birleşiminde önkol ve pençe hizası tarandı. İlk yerleşimde çocuğun gülüşüne yaklaşan kulak ve portakal aşağı alındı. `kontrol1/tepkiler.png` hareketin iki karesini gösteriyor.

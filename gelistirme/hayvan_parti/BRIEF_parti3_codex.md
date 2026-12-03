# Hayvan partisi 3: aslan, at, unicorn, T-Rex, Kuromi (Codex Sol, 3 Ara 2026)

Çalışma yeri: bu worktree (dal `hayvan-parti-3`, parti 2 `d5dfab8` tabanı). Önce oku: `BRIEF_parti2_codex.md`, `akis_parti2.md`, `BRIEF_parti2_duzeltme.md`, `BRIEF_parti2_duzeltme2.md` (bu klasörde; aynı yöntem, aynı kurallar, düzeltme turlarında çıkan hataları BU SEFER BAŞTAN yapma), `gelistirme/avatar_uretim/NOTLAR.md` ("Hayvan partisi 1" ve "2"), `gelistirme/avatar_uretim/v2_hayvan_parti2.py`, `gelistirme/PLAN_avatar_v2.md` (30 Kas KARAR), `src/avatar/poseV2.ts`, `src/avatar/companionContact.ts`, `src/avatar/Avatar.tsx`, `src/avatar/catalog.ts`.

## Hedef
Parti 1-2 kuralı aynen: her tür için TEK kanonik çizim (onaylı çocuk portresi çizgisi: koyu sıcak kahve kontur, yumuşak mat boyama, gerçekçi tüy/pul yok, kirpikli iri bebek gözü yok; tavşan/köpek çizimi stil referansı). Dükkân kartı (`public/av/pet/<id>.webp`), Yanımda ve etkileşim sahnesi aynı karakterden. Her tür kendine özgü dokunma tepkisi (manifestte `reaction`, `prefers-reduced-motion` açıkken hareket yok, yazı görünür).

1. **Aslan (yavru): kucak.** Kedi/panda gibi `cradle-*` katmanlarıyla; yelesi küçük ve yumuşak, korkutucu değil. Tepki: minik kükreme, ağzı açılır + "Rrr!".
2. **At (tay): el uzanmış.** Tay çocuğun yanında durur, burnunu/başını çocuğun uzanan eline yaslar (Akış T temas kolu). Tepki: başını sallar, yelesi oynar + "Hiii!".
3. **Unicorn: el uzanmış.** Atla aynı sahne mantığı ama ayrı çizim (pastel yele, küçük altın boynuz). Tepki: boynuzdan minik yıldız/ışıltı + "Pırıl!".
4. **T-Rex (yavru, sevimli): el uzanmış.** Çocuğun yanında, minik kollarından biriyle çocuğun eline çak yapar (kol gerçekten ele değsin). Dişleri görünmesin ya da yuvarlak/çok küçük olsun. Tepki: kuyruk sallar, zıplar + "Raawr!".
5. **Kuromi (fan art, kendi çizimimiz): el uzanmış / el ele.** Kısa beyaz-siyah sivri kulaklı başlık, pembe kafatası, küçük siyah kanat-kuyruk; aynı çocuk portresi çizgisinde, resmî görselin kopyası değil. Çocuğun yanında durur, elini çocuğun eline verir. Tepki: göz kırpar, kuyruk sallanır + "Hihi!". **Yeni tür:** `catalog.ts`'e ekle (id `kuromi`, ad "Kuromi", fiyat 80, emoji 🖤 ya da yakın), `scripts/shop-sql.ts` ile SQL üret, `supabase/migrations/0017_kuromi.sql` (yalnız ekleme; canlıda orkestratör çalıştıracak).
6. Bu türlerde kayıtlı poz ya da Elimde eşyası yoksa birincil etkileşim varsayılan (parti 1-2 kuralı). Diğer türlere dokunma. Eski at/aslan/unicorn/T-Rex sahne görselleri varsa yeni kanonikle değişsin.

## Parti 2'den ders (baştan uygula)
- **Boy:** at, unicorn ve T-Rex en az çocuğun omuz-göğüs hizasına kadar boylu; aslan yavrusu kucakta kedi/panda kadar okunur. Hayvanlar küçük kalmasın.
- **Çocuk yerinde kalır:** çocuk diğer sahnelerdeki (kucak, avuç, yanımda) yerinde ve boyunda; hayvana yer için çocuğu sola kaydırma. Gerekirse hayvan çocuğun önüne/yanına hafif bindirir ya da tüm sahne birlikte hafif küçülür.
- **Kart kenarı:** ana sayfa avatar kartı (375×812 ekranda ~230×200 px, yuvarlak köşeli bej kart), 160 px ayna ve 80 px dükkân önizlemesinde hiçbir şey (saç, kulak, kuyruk, boynuz, yele) kart kenarından taşmasın ya da kesilmesin. Kontrolü kendi tahmini kadrajınla değil, `Avatar.tsx` ve ana sayfa bileşenindeki GERÇEK kart kırpımı/maskesiyle yap.
- Büyütme bulanıklaştırmasın: webp'yi kaynak PNG'den büyük boyuttan üret.

## Doğrulama (bu ortamda başsız Chrome ve localhost engelli)
- Tarayıcı açma. Python/PIL kontrol tabakaları `gelistirme/hayvan_parti/kontrol3/` (kontrol_parti2.py/export.mjs'i parti3'e uyarla): her tür için 14 kıyafet, 5 ten × 3 saç (kısa, uzun, başörtüsü) + afro + 2 şapka (bere, kep) alt kümesi, 80 px dükkân kartı, eski/yeni yan yana, tepki kareleri, ve gerçek kart kırpımıyla beş türün yan yana `kontrol3/kart_gercek_kadraj.png`. Kendin bak, kötü çizimi yeniden üret. El teması olan türlerde (at, unicorn, T-Rex, Kuromi) el ile hayvan arasında alfa örtüşmesini ölç.
- `npx tsc --noEmit` ve `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --configLoader runner --outDir dist --emptyOutDir` temiz.
- Telefon boyu tarayıcı kontrolünü orkestratör (Claude) yapacak.

## Kayıt
İstemler, deneme sayısı, süre `gelistirme/avatar_uretim/NOTLAR.md` → "Hayvan partisi 3 (3 Ara)". Ana PNG'ler `kaynak/v2/`, paketleme `gelistirme/avatar_uretim/v2_hayvan_parti3.py`. Not: `gelistirme/hayvan_parti/akis_parti3.md` (ne yapıldı → dosyalar → kalan/şüpheli; her tür için hangi pozu seçtin).

## Kurallar
Bellek 6 GiB altında, ağır işleri sırayla. Tarayıcı penceresi açma, commit atma, push yok. Diğer türlerin ve sahnelerin görünümünü bozma; satın alımlar/`equipped` değişmesin. Uydurma sonuç yazma. Son mesaj ≤8 satır: ne yaptın, neyi göremedin.

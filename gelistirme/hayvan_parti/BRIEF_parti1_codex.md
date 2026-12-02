# Hayvan partisi 1: kanonik çizim + kucak (Codex Sol, 2 Ara 2026)

Çalışma yeri: bu worktree (dal `hayvan-parti-1`, main `aa45612` tabanı). Önce oku: `gelistirme/PLAN_avatar_v2.md` (en üstteki 30 Kas KARAR ve "Kullanıcının 28 Kas akşamı eklediği hedefler" madde 3), `gelistirme/avatar_uretim/NOTLAR.md` ("Avatar v2 · 2. gün pilotu"), `gelistirme/avatar_uretim/BRIEF_v2_gun2.md` (pilotun yöntemi ve stil kuralları), `gelistirme/hayvan_parti/ORTAK_KURALLAR.md`, `src/avatar/poseV2.ts`, `src/avatar/Avatar.tsx`, `src/avatar/catalog.ts`, `public/av/pose/v2/manifest.json`, `gelistirme/avatar_uretim/v2_hayvan.py`, `v2_poz.py`.

## Hedef (bu partide 5 tür)
Kural: her tür için TEK kanonik çizim. Dükkân kartı, "Yanımda" duruşu ve poz sahnesi aynı karakterden gelir (bugün dükkânda `public/av/pet/<id>.webp` eski çizim, sahnede v2 çizimi; bu fark kalkacak).

1. **Civciv ve tavşan:** v2 çizimleri (`kaynak/v2/chick.png`, `rabbit.png`) zaten var. Dükkân kartı + Yanımda görselini bunlardan türet (gerekirse aynı karakterin oturan/ayakta tam boy hali ImageGen ile, referans olarak v2 çizimi verilerek). Sahne çizimi değişmez.
2. **Kedi, panda, kapibara: kucak pozu.** Her biri için tavşanla aynı çizgide (onaylı çocuk portresi stili: koyu sıcak kahve kontur, yumuşak boyama, gerçekçi tüy yok, iri bebek gözü/kirpik yok) kanonik çizim ImageGen ile. Kucak sahnesi mevcut 14 kıyafetin `cradle-*` gövde/ön katmanlarını kullanır (tavşan nasıl çalışıyorsa); hayvan göğse sokulmuş, önkol göğsünün/karnının önünde, ağırlık okunuyor. Boyları farklı: panda ve kapibara tavşandan tombul, kedi ince; petRect'i türe göre ayarla, ön kol hayvanı garip kesmesin.
   - Kedinin eski sahneleri (`public/av/pose/cat-cradle.webp`, `cradle-cat-pet.webp`, `contact/` altındaki kedi temas sahnesi) yeni kanonik kediyle değiştirilsin; temas sahnesindeki kol katmanları (Akış T) bozulmasın. Kedinin birincil etkileşimi kucak.
   - **Kapibara yeni tür:** `catalog.ts`'e ekle (ad "Kapibara", fiyat 80, emoji yoksa 🦫 benzeri yakın bir şey), `scripts/shop-sql.ts` ile SQL üret ve `supabase/migrations/` altına sıradaki numarayla migration yaz (yalnız ekleme; canlıda orkestratör çalıştıracak). Kapibara sakin, yarı kapalı gözlü, tepesinde küçük bir portakal olabilir (tatlı ama abartısız).
3. **Dokunma tepkisi (her biri kendine özgü, manifestte `reaction`):** kedi gözlerini kısıp başını sürter + "Mırr", panda başını yana yatırıp bambu sallar ya da kulak oynatır + "Hı-hı!", kapibara gözünü yavaşça kırpar, portakal hafifçe sallanır + "…mutlu". Civciv ve tavşanın mevcut tepkileri kalsın. Ayaklar/pençeler temas yerinden kaymasın; `prefers-reduced-motion` açıkken hareket yok.
4. **Dükkân kartı ve Yanımda:** 5 türün `public/av/pet/<id>.webp` görseli kanonik çizimden; 70-90 px kartta okunuyor olsun. Diğer 84 türe dokunma.

## Doğrulama (bu ortamda başsız Chrome ve localhost engelli)
- Tarayıcı açmaya uğraşma. Python/PIL ile katmanları birleştirip kontrol tabakası üret: `gelistirme/hayvan_parti/kontrol1/`: her yeni tür için 14 kıyafet × kucak (tek ten/saç), 5 ten × 3 saç (kısa, uzun, başörtüsü) × tişört alt kümesi, dükkân kartı 80 px ve Yanımda; eski/yeni yan yana. Bunlara kendin bak, kötü çizimi yeniden üret.
- `npx tsc --noEmit` ve `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --configLoader runner --outDir dist --emptyOutDir` temiz.
- Telefon boyu tarayıcı kontrolünü orkestratör (Claude) yapacak.

## Kayıt
- Ana PNG'ler `gelistirme/avatar_uretim/kaynak/v2/`, web webp'leri `public/av/pose/v2/` ve `public/av/pet/`. İstemler, deneme sayısı ve süre `gelistirme/avatar_uretim/NOTLAR.md`'ye yeni başlık "Hayvan partisi 1 (2 Ara)". Sonraki partiler (köpek el uzanmış, papağan omuz, fil; sonra aslan, at, unicorn, T-Rex) bu hıza göre planlanacak.
- Not: `gelistirme/hayvan_parti/akis_parti1.md`: ne yapıldı → dosyalar → kalan/şüpheli.

## Kurallar
Bellek 6 GiB altında, ağır işleri sırayla yap. Tarayıcı penceresi açma, commit atma, push yok. Diğer türlerin ve sahnelerin (portre, avuç, temas kolu, Elimde) görünümünü bozma; mevcut öğrencilerin satın alımları/`equipped` değişmesin. Uydurma sonuç yazma. Son mesaj ≤8 satır: ne yaptın, neyi göremedin.

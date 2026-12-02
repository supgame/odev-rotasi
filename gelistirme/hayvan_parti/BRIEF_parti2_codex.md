# Hayvan partisi 2: köpek, papağan, fil (Codex Sol, 2 Ara 2026)

Çalışma yeri: bu worktree (dal `hayvan-parti-2`, main'deki parti 1 tabanı). Önce oku: `gelistirme/hayvan_parti/BRIEF_parti1_codex.md` ve `akis_parti1.md` (aynı yöntem, aynı kurallar), `gelistirme/avatar_uretim/NOTLAR.md` ("Hayvan partisi 1"), `gelistirme/PLAN_avatar_v2.md` (30 Kas KARAR), `src/avatar/poseV2.ts`, `src/avatar/companionContact.ts`, `src/avatar/Avatar.tsx`, `gelistirme/v3_denetim/notlar/` içindeki Akış T notu varsa (temas kolu: uzanan kol her kıyafetin kendi kumaşı).

## Hedef
Parti 1'deki kural aynen: her tür için TEK kanonik çizim (onaylı çocuk portresi çizgisi: koyu sıcak kahve kontur, yumuşak boyama, gerçekçi tüy yok, kirpikli iri bebek gözü yok). Dükkân kartı (`public/av/pet/<id>.webp`), Yanımda ve etkileşim sahnesi aynı karakterden.

1. **Köpek: el uzanmış.** Köpek çocuğun yanında oturur, bir patisini çocuğun uzanan eline verir (çak/pati). Mevcut `temas` (kedi/köpek/tavşan) sahnesinin uzanan kolu (14 kıyafet, Akış T) kullanılabilir; el ile pati gerçekten temas etsin, pati elin önünde/üstünde doğru katmanda. Eski köpek çizimleri (`public/av/pose/dog-cradle.webp`, `pose/v2/cradle-dog-pet.webp`, temas köpeği) yeni kanonik köpekle değişsin. Tepki: kuyruk sallar, başını yana eğer + "Hav!".
2. **Papağan: omuz.** Papağan çocuğun omzuna konmuş (ya da mevcut `parrot-grip` parmakta pozu, hangisi telefonda daha iyi okunuyorsa; seçimini gerekçesiyle yaz). Omuzdaki pençeler kıyafetin üstünde, saçın doğru katmanında (uzun saç, başörtüsü, afro ve şapkalarla çakışmasın). Tepki: kanat çırpar + "Merhaba!".
3. **Fil: el uzanmış (büyük hayvan).** Yavru fil çocuğun yanında durur, hortumunu uzatıp çocuğun eline değdirir; çerçeveye sığsın, çocuğu ezmesin. Tepki: hortumu kaldırıp "Pırrt!" (minik su/kalp efekti olabilir).
4. Bu üç türde kayıtlı poz ya da Elimde eşyası yoksa birincil etkileşim varsayılan olsun (parti 1 kuralı). Diğer türlere dokunma.

## Doğrulama (bu ortamda başsız Chrome ve localhost engelli)
- Tarayıcı açma. Python/PIL kontrol tabakaları `gelistirme/hayvan_parti/kontrol2/`: her tür için 14 kıyafet, 5 ten × 3 saç (kısa, uzun, başörtüsü) + afro + 2 şapka (bere, kep) alt kümesi, 80 px dükkân kartı, eski/yeni yan yana, tepki kareleri. Kendin bak, kötü çizimi yeniden üret.
- `npx tsc --noEmit` ve `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --outDir dist --emptyOutDir` temiz.
- Telefon boyu tarayıcı kontrolünü orkestratör (Claude) yapacak.

## Kayıt
İstemler, deneme sayısı, süre `gelistirme/avatar_uretim/NOTLAR.md` → "Hayvan partisi 2 (2 Ara)". Not: `gelistirme/hayvan_parti/akis_parti2.md` (ne yapıldı → dosyalar → kalan/şüpheli). Migration gerekmez (üç tür katalogda var).

## Kurallar
Bellek 6 GiB altında, ağır işleri sırayla. Tarayıcı penceresi açma, commit atma, push yok. Diğer türlerin ve sahnelerin görünümünü bozma; satın alımlar/`equipped` değişmesin. Uydurma sonuç yazma. Son mesaj ≤8 satır: ne yaptın, neyi göremedin.

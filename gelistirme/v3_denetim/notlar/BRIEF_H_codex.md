# Akış H: baş birleştirici (Codex, GPT Sol)

Önce oku: bu klasördeki `ORTAK_KURALLAR.md` ve `bulgu_G1.md`, `bulgu_G2G5G6G7.md` (+ `gelistirme/v3_denetim/telefon/G1/`, `G2G5G6G7/` ekranları).
Bu worktree'de önceki ajanın YARIM işi var: commit 317dc5d (saç/şapka/kulak/gözlük katmanları `src/avatar/head.ts`'e taşındı, davranış aynı) +
commit'lenmemiş değişiklikler (`git diff`: head.ts, render.ts, manifest.json, göz maskeleri `eshape_*_mask.webp`; yeni `hair/afro_fill_fit*.webp`,
`hat/bear_cut.webp`, `hat/bucket_cut.webp`, `gelistirme/avatar_uretim/bas/uret.py`, `goz_maske.py`). Oku; iyiyse üstüne devam et, değilse düzelt.

Görev: baş bölgesinin (saç × şapka × kulak × yüz × gözlük × göz rengi) bulgu notlarındaki BÜTÜN kurallarını düzelt:
G1 A–F (kovboy alın yaması, taç kel kafa + düz kesik saç, uzun saç × şapka ince gri çizgi ve basamak, afro × şapka bloklar, başörtüsü × siperlik, spiky kanat),
G2/G5 1–5 (afro arka saç düz alt kenar şapkasız da, afro × siperlik dikişi, taç, başörtüsü × şapka, uzun saç × dar şapka basamağı), G7 göz rengi maskesi (alt kapak/beyaza taşma).
Yöntem serbest: mevcut ImageGen çizimlerinden maske/kesim türetmek (Python/PIL, `gelistirme/avatar_uretim/bas/`), katman sırası, şapkaya göre saç biçimi seçimi.
Yeni çizim üretme (ImageGen/görsel model YOK); bir kural yalnız yeni çizimle çözülürse dur, hangi çizim gerektiğini yaz.

Dokunabileceğin dosyalar: `src/avatar/head.ts`, `src/avatar/render.ts` (yalnız baş/maske kısmı), `src/avatar/Avatar.tsx` (yalnız head.ts çağrısı), `public/av/hair/`,
`public/av/hat/`, `public/av/features/`, `public/av/manifest.json` (yalnız bu klasörlerin girdileri), `gelistirme/avatar_uretim/bas/`, `gelistirme/v3_denetim/telefon/H/`,
`gelistirme/v3_denetim/notlar/akis_H.md`. Poz/sahne dosyalarına (poseV2*, companion*, held*, public/av/pose/) ve audit.ts/Denetim.tsx'e DOKUNMA (başka akışlar).
`catalog.ts` id'leri, `Equipped`, `<Avatar>` props'u değişmez.

Sunucu: orkestratör http://localhost:5211'de bu worktree'nin `dist/` klasörünü sunuyor. Değişiklikten sonra
`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --outDir dist --emptyOutDir` yap, sunucu yeni dosyayı verir. Sunucu başlatma/durdurma.
Ekran: `PORT=5211 gelistirme/v3_denetim/tel.sh ...`, `PORT=5211 gelistirme/v3_denetim/tabaka.sh ...` (yalnız başsız Chrome).
Onay ölçüsü ORTAK_KURALLAR'daki gibi: her kural için telefon boyunda ÖNCE/SONRA ekranı ve etkilenen eksenin tamamı ızgarada gözle; küçük önizlemeye "oldu" deme.
`npx tsc --noEmit` ve build temiz geçmeli. `akis_H.md`: kural → önce/sonra dosyası → taranan birleşim sayısı → kalan.

Tarayıcı penceresi açma, commit atma, push yok. Bir şey çalışmazsa (Chrome sandbox, sunucu) açıkça yaz, uydurma sonuç yazma.
Son mesaj ≤8 satır, dürüst: hangi kural düzeldi (kanıtla), hangisi kaldı, neyi göremedin.

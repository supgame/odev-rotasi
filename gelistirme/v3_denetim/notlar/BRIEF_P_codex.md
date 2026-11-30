# Akış P: 14 kıyafet × 2 poz (Codex, GPT Sol)

Önce oku: bu klasördeki `ORTAK_KURALLAR.md` ve `bulgu_G3G4.md` (+ `gelistirme/v3_denetim/telefon/G3G4/` ekranları).
Prototip (main 685e0bc, başarılı): `gelistirme/avatar_uretim/v2_kiyafet/uyarla.py` kıyafeti v2 pozuna kodla türetiyor (kaynak: `kaynak/`, ara çıktılar `ara/`).
Bu worktree'de önceki ajanın YARIM işi var, commit yok (`git diff`: uyarla.py + `public/av/pose/v2/` altında cradle/palm dosyaları; ekranlar `gelistirme/v3_denetim/telefon/P/once`).
Oku; iyiyse üstüne devam et, değilse düzelt.

Görev: 14 kıyafetin HER BİRİ için v2 iki pozu kodla türet: `cradle` (Kucağımda, kollar önde) ve `palm` (Avucumda). Şu an cradle'da 6, palm'da daha az kıyafet var.
Ölçü: uzun kollu giyside kol giysinin kendi renginde/deseninde uzun, omza bağlı; kısa kolluda kısa kol + ten önkol; yama/manşet/yabancı parça yok; gövde panel içinde düz kesik bitmiyor;
desen (çizgili, zırh, astronot, dinozor, süper kahraman, doktor) korunuyor. Sonra sahnelerde kullan: kucak-tavşan/kedi/köpek/civciv ve avuç-civciv
v2 pozla bütün 14 kıyafette çizilsin (eski kucak/avuç çizimine düşmesin); temas-kedi/köpek/tavşan için de aynı kol çözümü uygulanabiliyorsa uygula, olmuyorsa nedenini yaz.
G4: kucakta Elimde eşyası (hayalet el, havada eşya), uçurtma yama kolu, tahta araba çerçeve dışı manşet — bunları da poz tarafında çöz ya da gizleme kuralı öner.
Yeni çizim üretme (ImageGen/görsel model YOK); bir kıyafet yalnız yeni çizimle çözülürse dur, hangisi olduğunu yaz.

Dokunabileceğin dosyalar: `gelistirme/avatar_uretim/v2_kiyafet/`, `public/av/pose/` (+ `public/av/pose/v2/manifest.json`), `src/avatar/poseV2.ts`, `poseV2.css`, `poseV2Jaw.ts`,
`companionCradle.ts`, `companionContact.ts`, `dogCradle.ts`, `held.ts`, `HeldScene.tsx`, `gelistirme/v3_denetim/telefon/P/`, `gelistirme/v3_denetim/notlar/akis_P.md`.
Baş dosyalarına (head.ts, render.ts, public/av/hair|hat|features) ve audit.ts/Denetim.tsx'e DOKUNMA (başka akışlar). Avatar.tsx'te zorunluysa yalnız sahne seçimi satırları, akis_P.md'ye yaz.
`catalog.ts` id'leri, `Equipped`, `<Avatar>` props'u değişmez; satın alınmış hiçbir şey kaybolmaz.

Sunucu: orkestratör http://localhost:5212'de bu worktree'nin `dist/` klasörünü sunuyor. Değişiklikten sonra
`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --outDir dist --emptyOutDir` yap. Sunucu başlatma/durdurma.
Ekran: `PORT=5212 gelistirme/v3_denetim/tel.sh ...`, `PORT=5212 gelistirme/v3_denetim/tabaka.sh ...` (yalnız başsız Chrome).
Onay ölçüsü ORTAK_KURALLAR'daki gibi: her kıyafet × poz için telefon boyunda ÖNCE/SONRA ve G3'ün etkilenen satırlarının tamamı ızgarada gözle.
`npx tsc --noEmit` ve build temiz geçmeli. `akis_P.md`: kıyafet × poz → önce/sonra dosyası → taranan birleşim → kalan.

Tarayıcı penceresi açma, commit atma, push yok. Bir şey çalışmazsa açıkça yaz, uydurma sonuç yazma.
Son mesaj ≤8 satır, dürüst: kaç kıyafet × poz bitti (kanıtla), hangisi kaldı, neyi göremedin.

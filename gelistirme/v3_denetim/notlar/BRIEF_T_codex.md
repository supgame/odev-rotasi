# Akış T: temas-kedi/köpek/tavşan kolu (Codex Sol)

Çalışma yeri: bu worktree (`avatar-birlesik`). Önce `ORTAK_KURALLAR.md`, `akis_P.md` (Açık kalanlar), `akis_B.md` oku. Mevcut commitlenmemiş değişiklikler (Akış B) korunacak.

## Sorun
`temas-kedi`, `temas-kopek`, `temas-tavsan` sahnelerinde çocuk tek koluyla yandaki hayvanı seviyor. 14 kıyafetin hepsinde aynı kısa manşet + çıplak önkol geometrisi kullanılıyor: örneğin kış montunda montun altından çıplak önkol çıkıyor, manşet saçın önüne geliyor. Son taramada (gelistirme/v3_denetim/birlesik/denetim2/G3.json, G8.json) bu üç sahnede her biri 196 `kopuk-manset`, 140 `ciplak-kol`, 70-83 `hayvan-katman` (saçın örtülmesi) bulgusu var; başka sahnede yok.

## İstenen
- Uzanan kol, her kıyafette o kıyafetin kendi kolu olsun: uzun kollu kıyafette kumaş bileğe kadar (kıyafetin rengi/deseni, manşeti), kısa kolluda (tişört vb.) kısa kol + ten önkol. Omuz gövdeye kesintisiz bağlansın, el hayvana değsin.
- Kol saçın önüne yanlış yerde binmesin; omuz çizgisi saçın arkasından doğru görünsün.
- Yol önerisi: P'nin `gelistirme/avatar_uretim/v2_kiyafet/uyarla.py` yaklaşımı (kıyafeti koda göre poz katmanına türetmek) temas kolu için de uygulanabilir; 14 kıyafet × tek temas kolu katmanı üret, `companionContact.ts`/`render.ts` bağla. Daha iyi bir yol bulursan gerekçesini yaz.
- Kedi, köpek, tavşanın üçü de aynı kolu paylaşıyorsa tek set yeter; konumu farklıysa sahne başına ayarla.

## Doğrulama (ÖNEMLİ: bu ortamda başsız Chrome ve localhost engelli)
- Tarayıcı açmaya uğraşma. Kendi kontrolün için Python/PIL ile katmanları birleştirip 14 kıyafet × 3 sahne önce/sonra PNG tabakası üret: `gelistirme/v3_denetim/telefon/T/` (once/, sonra/, tabaka.png). Bunlara kendin bak.
- `npx tsc --noEmit` ve `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --configLoader runner --outDir dist --emptyOutDir` temiz geçmeli. Tarayıcı taramasını ve gözle telefon kontrolünü orkestratör (localhost:5214) yapacak.
- Notu `gelistirme/v3_denetim/notlar/akis_T.md`'ye: kural → önce/sonra dosyası → kalan.

## Kurallar
Bellek 6 GiB altında. Tarayıcı penceresi açma, commit atma, push yok. Diğer sahneleri (portre, kucak, avuç, yan) bozma. Uydurma sonuç yazma. Son mesaj ≤8 satır: ne yaptın, neyi göremedin.

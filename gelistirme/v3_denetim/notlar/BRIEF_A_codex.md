# Akış A: otomatik denetim (Codex, GPT Sol)

Önce oku: `gelistirme/v3_denetim/notlar/ORTAK_KURALLAR.md` ve aynı klasördeki üç `bulgu_*.md` (+ `gelistirme/v3_denetim/telefon/` ekranları).
Bu worktree'de bir önceki ajanın YARIM işi var (`git diff`: `src/avatar/audit.ts` büyük ölçüde yeniden yazılmış, `grup_denetle.sh` değişmiş). Oku; iyiyse üstüne devam et, değilse düzelt. Sıradaki adımı "Denetim sayfası: probe hook + özet tablo" idi.

Sorun: `src/avatar/audit.ts`'in otomatik kontrolleri gözle bulunan bozuklukların neredeyse hiçbirini yakalamadı (G1, G2, G5'te 0 şüpheli; gözle yüzlerce bozuk). Görev: kontrolleri, bulunan HER bozukluk sınıfını yakalayacak şekilde yeniden yaz ve kanıtla. Sınıflar en az: şapka altında saç düz yatay/dikey kesik ve basamak; ten renkli yama (alında, kafada); şapka/taç arasından kel kafa; ince yarı saydam çizgi taşması; omza bağlı olmayan kol/manşet, uzun kollu giyside çıplak kol (kıyafetin ayaktaki kol rengiyle karşılaştır); kıyafet gövdesinin düz kesilip bitmesi; eşyanın elde değil havada durması, "hayalet" dolgusuz el; maskenin göz kapağına/beyaza taşması; hayvanın kolla yanlış katmanı. Yaklaşım serbest, ama hız önemli: bütün gruplar başsız Chrome'da makul sürede koşmalı.

Kanıt: mevcut (bozuk) kodda her bozuk sınıftan gözle bilinen örnekleri işaretliyor mu (bulgu notlarındaki temsilciler, sınıf başına en az 5), gözle temiz bilinenlerde (temiz_*/TEMIZ_* ekranlarındaki kombinler) yanlış alarm oranı ne. Tabloyu `gelistirme/v3_denetim/notlar/akis_A.md`'ye yaz. `Denetim.tsx`'e sonuç dökümü ekle: grup başına sınıf × sayı; `gelistirme/v3_denetim/grup_denetle.sh` `PORT` ile çalışsın. Otomatik kontrol ONAY vermez, yalnız şüpheli sıralar.

Gruplara bak: eksik eksen varsa ekle (ör. saç × şapka × kıyafet × sahne × hayvan sınıfı, Elimde × sahne × hayvan).

Dokunabileceğin dosyalar: `src/avatar/audit.ts`, `src/avatar/Denetim.tsx`, `src/avatar/denetim.css`, `gelistirme/v3_denetim/*.sh|*.mjs`, `gelistirme/v3_denetim/notlar/akis_A.md`. Avatar.tsx/render.ts/head.ts'e DOKUNMA (başka akışlar yeniden yazıyor; kontroller onların çıktısını yalnız `sceneParts`/`compose` üzerinden görsün).

Sunucu: orkestratör http://localhost:5213'te bu worktree'nin `dist/` klasörünü sunuyor. Değişiklikten sonra `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --outDir dist --emptyOutDir`. Sunucu başlatma/durdurma. Diğer akışlar 5211/5212'de baş ve poz katmanını yeniden yazıyor; kontrollerin çıktıdan bağımsız, genel kalsın. `npx tsc --noEmit` ve build temiz geçmeli.

Tarayıcı penceresi açma (yalnız başsız Chrome), commit atma, push yok. Sunucu ya da başsız Chrome sandbox yüzünden çalışmazsa bunu açıkça yaz, uydurma sonuç yazma.
Son mesaj ≤8 satır, dürüst: hangi sınıf yakalanıyor/yakalanmıyor (sayıyla), yanlış alarm oranı, neyi koşturamadın.

# Avatar yeniden yapım — ortak kurallar (orkestratör, 29 Kas 2026)

Karar: 2D ImageGen çizimleri ve katalog kalıyor; çizimleri birleştiren katman (baş birleştirici, sahne/poz, denetim) baştan yazılıyor.
Bulgular: bu klasörde `bulgu_G1.md`, `bulgu_G3G4.md`, `bulgu_G2G5G6G7.md` + ekranlar `gelistirme/v3_denetim/telefon/`.
Prototip (başarılı, main'de 685e0bc): `gelistirme/avatar_uretim/v2_kiyafet/uyarla.py` kıyafeti v2 pozuna kodla türetiyor.

Değişmez: Supabase, öğrenci/öğretmen akışı, ödev, yıldız, dükkân, satın alma; `catalog.ts` id'leri, `Equipped` alanları; `<Avatar>` props'u.
Satın alınmış hiçbir şey kaybolmaz. Görsel üretim aracı (ImageGen/Astra/Gemini) yok; çizim gerekirse ORKESTRATÖRE sor (GPT 6.2 az sayıda izinli).

Çalışma: kendi worktree dalında; commit serbest (mesaj sonu `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`), push YOK.
Yalnız sana verilen dosyalara yaz. Sunucu: kendi dist'in + `npx vite preview --outDir <dist> --port <sana verilen> --strictPort --bypass-lock`
(8765, 5193, 5194, 5196, 5198, 5207, 5209 başkalarının). Araçlar: `gelistirme/v3_denetim/tel.sh` (tek kombin, 360 px 2x; `PORT=`),
`tabaka.sh` (ızgara z=240 2x; `PORT=`; k süzgecinde kelimeler arası `%2B`).

Onay ölçüsü: her düzelttiğin kural için telefon boyunda (≥ hücre 280 px görünür, tam çözünürlük kırpıntı) ÖNCE/SONRA ekranı; küçük önizlemeye
"oldu" deme. Etkilenen eksenin TAMAMINI ızgarada gözle tara (yalnız temsilci değil). Ekranlar `gelistirme/v3_denetim/telefon/<akış>/`,
not `bu klasör/akis_<ad>.md` (kural → önce/sonra dosyası → taranan birleşim sayısı → kalan). Son mesaj ≤8 satır, dürüst: neyi göremedin.

## DURAKLATILDI (29 Kas, kullanıcı "şimdilik durdur, devam et deyince devam")
H, P, A akışları başladıktan kısa süre sonra durdu; worktree'lerde (agent-adbdae…=H, agent-a5fff…=P, agent-aed49…=A) commit yok, yalnız
telefon/H ve telefon/P altında birkaç önce-ekranı. Devamda: aynı brief'lerle yeniden başlat (main 685e0bc'den), sunucuyu yeniden kur
(build → scratch dist, preview 5209).

## DEVAM (29 Kas): H, P, A yeni worktree'lerde yeniden başladı; orkestratör sunucusu 5209.

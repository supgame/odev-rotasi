# Brief: Afro saç düzeltmesi (5 Ara 2026)

## Sorun (kullanıcı ekran görüntüsüyle şikâyet etti)
Afro saç kafaya oturmuyor, yüzün arkasına yapıştırılmış peruk gibi:
- Alın çok büyük ve çıplak; saç çizgisi pürüzsüz tek bir yay, alına/şakaklara düşen bukle yok.
- Şakak/kulak hizasında yanağın üstüne binen, kenarı sert koyu saç lekeleri var (iki yanda).
- Sonuç: yüz bir maske gibi saçın önüne konmuş görünüyor.

Bak (demo: `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite`):
`#/denetim?tek=portre&z=440&eq={"hair":"hair_afro","hcolor":"hcolor_auburn"}`, aynısı `tek=temas-tavsan`, `tek=kucak-tavsan`; ızgara `#/denetim?g=G1&k=afro`.

## İlgili dosyalar
- `public/av/manifest.json` → `hair_afro` (layers front/frontUnderHat/fill/fillUnderHat, mask, ref, fit)
- `public/av/hair/afro_front*.webp`, `afro_fill*.webp`, `afro_hat_fill_hat*.webp`
- `src/avatar/head.ts` (saç × şapka kuralları; afro `puff`), `src/avatar/render.ts` (boyama sözleşmesi: maske + ref)
- Üretim/boyama sözleşmesi: `gelistirme/avatar_uretim/BRIEF.md`

## İstenen
1. Afro'nun ön katmanını yeniden çiz (ImageGen, mevcut stil: kalın mürekkep çizgi, yumuşak boya): alın çizgisinde doğal küçük bukleler, alın daha az çıplak, şakaklar saçla yumuşak bağlansın; yanaklardaki sert koyu lekeler gitsin.
2. Hacim ve silüet aynı kalsın (fit.top değerleri, şapka kuralları bozulmasın). Değişirse fit değerlerini yeniden ölç.
3. Boyanabilir kalsın: maske + ref sözleşmesine uy; bütün saç renklerinde (siyah, sarı, kızıl, pembe, gümüş...) doğru görünsün.
4. Şapkalı halleri (frontUnderHat) ve bütün yüz şekilleri/kulaklarla kontrol et (G1, G5 ızgarası).
5. Sahnelerde (portre, kucak, temas/Yanımda, Elimde) kontrol et.

Yalnız görünüm katmanı: Supabase, ödev, yıldız, satın alma kodlarına dokunma.

## Teslim
- Bu worktree'de commit (dal polish-cizim).
- Önce/sonra görselleri: `gelistirme/polish/afro_*.png` (en az 4 saç rengi, 3 şapka, 2 sahne).
- `npx tsc -b` temiz.
- Kısa rapor: ne değişti, neyi doğruladın, ne açık kaldı.

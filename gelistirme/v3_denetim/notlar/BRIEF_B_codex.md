# Akış B: birleşik dalın denetimi ve düzeltmesi (Codex Sol)

Çalışma yeri: bu worktree (`avatar-birlesik` dalı). H (baş + H2 afro), P (14 kıyafet × 2 poz, G4 kuralları) ve A (otomatik denetim) buraya birleştirildi. Önce `ORTAK_KURALLAR.md`, `akis_H.md`, `akis_P.md`, `akis_A.md` oku.

## Durum
Birleşik halde `gelistirme/v3_denetim/grup_denetle.sh ALL gelistirme/v3_denetim/birlesik/denetim` çalıştırıldı (o klasördeki JSON'lar). A kendi dalında "çizim hatası yok" demişti ama birleşikte:
1. **Çökme:** G4/G4a/G4s'te 98+88 hücre `hata: TypeError: Cannot read properties of undefined (reading 'src')`. Muhtemel neden: P `held.ts`'te uçurtmanın `sleeve`'ini `undefined` yaptı, `audit.ts` ~407. satırda `sp.grip[0]/[1]`'i süzmeden `placeParts`'a veriyor. Doğrula, düzelt (app tarafında da aynı varsayım var mı bak).
2. **Baş şüphesi:** G1/G1s/G2/G5'te yüzlerce `ten-yama`, `sac-dikis`, `tepe`, `kel-kafa`. H başı yeniden yazdı; A'nın ölçüleri eski başa göre ayarlıydı. Her sınıftan en az 5 örneği telefon boyunda (300 CSS px, 2× DPR) gözle aç, gerçek bozulma mı yanlış alarm mı ayır.
3. **G3:** 588 `kopuk-manset`, 420 `ciplak-kol`, 224 `hayvan-katman`. P'nin açık bıraktığı temas-kedi/köpek/tavşan kolu (588) beklenen; geri kalanı yeni mi, örnekle.
4. **G4 `cerceve-disi` 252+264:** P manşeti panel kenarında kırpıyor; denetim kırpmayı görmüyor olabilir. Doğrula.

## İş
- Gerçek bozulmaları kodda düzelt (H/P'nin çözdüğünü geri bozma). Yanlış alarmlarda ölçüyü yeni başa/kırpmaya göre ayarla; ama A'nın 96/96 etiketli kusur yakalama başarısı düşmemeli (aynı kontrolü yeniden çalıştır).
- Temas-kedi/köpek/tavşan kolu: zaman kalırsa çöz; kalmazsa açık bırak, nedenini yaz.
- Tümünü yeniden tara, yeni JSON'ları `gelistirme/v3_denetim/birlesik/denetim2/`'ye yaz. Önce/sonra sayı tablosu + her düzeltme için önce/sonra ekranı `gelistirme/v3_denetim/notlar/akis_B.md`'ye.

## Kurallar
- Sunucu: orkestratör http://localhost:5214'te bu worktree'nin `dist/`'ini sunuyor (`PORT=5214`). Değişiklikten sonra `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --configLoader runner --outDir dist --emptyOutDir`. Sunucu başlatma/durdurma.
- `npx tsc --noEmit` ve build temiz geçmeli.
- Tek başsız Chrome, iş bitince kapat; bellek 6 GiB altında kal (PC daha önce çöktü). Tarayıcı penceresi açma, commit atma, push yok.
- Bir şey çalışmazsa açıkça yaz, uydurma sonuç yazma. Son mesaj ≤8 satır: ne düzeldi, sayılar, neyi gözle görmedin.

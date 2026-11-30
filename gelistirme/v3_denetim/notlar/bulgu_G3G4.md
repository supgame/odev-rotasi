# G3 + G4 göz denetimi (29 Kas 2026)

Yöntem: her sahne için tam ızgara z=240, 2x DPR (sabit tepe/çimen katmanı gizlenerek, yoksa son 2 satır görünmüyordu), hücreler kırpılıp en çok 2×4'lük tabakalarda, hücre ≥ 400 px okundu; şüpheliler ayrıca kol/el bölgesine yakınlaştırıldı.
Her sahne × 14 kıyafet: dalgalı uzun ve düz uzun (kol bölgesi) ile bakıldı, örgü bazı sahnelerde; saç ekseni: her sahnede mont × 14 saç + afro/başörtüsü/örgü ayrıca. G4: her sahnede uçurtma × 14 kıyafet, diğer 4 eşya × (tişört, zırh, mont, süper kahraman), kucaklarda karışık örnekler.
Otomatik tarama: G3 92 şüpheli, G4 45 şüpheli (çoğu "kol-rengi"); gözle gördüklerimin alt kümesi.
Kanıtlar: `gelistirme/v3_denetim/telefon/G3G4/` (bozuk_*, temiz_*, supheli_*).

## G3 (14 saç × 14 kıyafet × 12 sahne = 2352): ≈1520 bozuk

| Eksen / kural | Durum | Neden | Etkilenen | Temsilci dosya |
|---|---|---|---|---|
| kucak-tavşan × 12 kıyafet (tişört, kapüşonlu hariç) | bozuk | eski çizim: kollar çıplak, omuzda yabancı parça, uzun kollular kısa kollu, gövde panel içinde düz kesik biter (orkestratörün kuralı doğrulandı) | 12×14 = 168 | bozuk_G3_kucak_tavsan_eski_cizim_kural.jpg |
| kucak-kedi ve kucak-köpek × **14 kıyafet** | bozuk | v2 kapüşonlu yalnız tavşanda var; kedi/köpekte kapüşonlu da kısa kollu + çıplak önkol. Tüm kıyafetlerde gövde altı panelin içinde düz kesik (tişört dahil). Köpek × dinozor: sol kenar dikey kesik (otomatik "duz-kesik" de buldu) | 2×14×14 = 392 | bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg, bozuk_G3_kucak_kopek_dinozor_dikey_kesik.jpg |
| temas-kedi/köpek/tavşan × 14 kıyafet × 14 saç | bozuk | v2 yok: gövde yanından yapıştırma kısa manşet + çıplak önkol çıkıyor; omuzla bağlantısız. Uzun kollularda (kapüşonlu, eşofman, yakalı kazak, ceket, astronot, zırh, süper kahraman, doktor, dinozor, mont) çıplak kol; zırhta kumaş manşet yaması. Uzun saçta (dalgalı, düz uzun, örgü, başörtüsü) manşet saçın önünde, kol saçın içinden çıkıyor gibi | 3×14×14 = 588 | bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg, bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg, bozuk_G3_temas_tavsan_kural.jpg |
| avuç-civciv × 12 kıyafet (tişört, kapüşonlu hariç) | bozuk | eski çizim: yatay uzanan kol, düz kenarlı manşet yaması + çıplak önkol; uzun kollularda çıplak kol. Civciv de farklı (gerçekçi) çizim, v2'deki şirin civcivle tutarsız | 12×14 = 168 | bozuk_G3_avuc_eski_cizim_ciplak_kol_yama_manset_1.jpg / _2.jpg |
| kucak-civciv × 10 uzun kollu kıyafet (kapüşonlu, eşofman, yakalı kazak, ceket, astronot, zırh, süper kahraman, doktor, dinozor, mont) | bozuk | hepsinde tişört kolu çizilmiş: kısa kol + çıplak önkol, giysinin üstüne yapışık. Tişört, salopet, çizgili, forma temiz | 10×14 = 140 | bozuk_G3_kucak_civciv_kisa_kol_uzun_giyside.jpg / _2.jpg |
| saç = afro (bütün sahneler) | bozuk | kulak hizasında iki yanda koyu blok, altı düz yatay kesik. Yanımda·tilki'de ayrıca sol kenar dikey düz kesik (zürafa/ejderhada yok) | 168 (yukarıdakilere ek ≈64) | bozuk_G3_afro_kulak_blok_ve_dalgali_basamak_portre.jpg, bozuk_G3_afro_sol_dikey_kesik_yan.jpg, bozuk_G3_kucak_tavsan_eski_afro_kesik.jpg |
| saç = dalgalı uzun / kahküllü uzun / düz uzun (yüz kenarı) | şüpheli | yüz kenarında yanak hizasında ince basamak/dikiş (ön-arka saç katmanı); profil boyunda zor seçiliyor. Saç çiziminin işi (G1/G5), kıyafetten bağımsız | sayılmadı | supheli_G3_uzun_sac_yuz_kenari_basamak.jpg |
| kucak-tavşan v2 × düz uzun | şüpheli | sol tutam omzun önünden belde biter, sağ tutam omuzda düz biter (biri önde biri arkada) | 2 | supheli_G3_kucak_tavsan_v2_sag_sac_omuzda_biter.jpg |
| kucak-civciv (bütün) | şüpheli | civciv çeneye/ağıza biniyor, gülüş yarı kapanıyor | sayılmadı | kc görselleri |
| portre × 14 kıyafet × 14 saç (afro hariç) | temiz | yaka, başörtüsü, örgü her kıyafetle düzgün | 182 | — |
| yanımda ×3 × 14 × 14 (afro hariç) | temiz | hayvan düzgün, saç/kıyafet uyumlu, uzun saç kesik değil | 546 | temiz_G3_yan_normal_orgu.jpg, temiz_G3_yan_iri_mont_14sac_1.jpg, temiz_G3_afro_yan_uzun_iri_karsilastirma.jpg |
| avuç v2 / kucak-tavşan v2 (tişört, kapüşonlu) × 13 saç | temiz | tepe kesilmiyor, uzun saç kolun arkasında doğru; örgüde sağ örgü hayvan arkasında kayboluyor (kabul) | 52 | temiz_G3_avuc_v2_tshirt_hoodie_sac_tepe.jpg, temiz_G3_kucak_tavsan_v2_uzun_saclar.jpg |

## G4 (5 eşya × 14 kıyafet × 12 sahne = 840): ≈490 bozuk

Not: eşya takılınca avuç/temas sahneleri "yanımda" düzenine dönüyor ve hayvan çizgi film çizimine geçiyor (G3'teki gerçekçi kedi/köpek/tavşan/civcivle tutarsız; şüpheli, sayılmadı).

| Eksen / kural | Durum | Neden | Etkilenen | Temsilci dosya |
|---|---|---|---|---|
| kucak ×4 sahne × 5 eşya × 14 kıyafet | bozuk | eşya küçük ikon olarak solda havada; tutan eller dolgusuz beyaz "hayalet" çizgi; uçurtma ipi havada kesik biter, uçurtma omuza/kola biniyor | 4×5×14 = 280 | bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg, bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg, bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg |
| uçurtma × 8 kucak-dışı sahne × 14 kıyafet | bozuk | makarayı tutan el göğsün ortasından çıkıyor; altında sol ve alt kenarı düz kesik manşet yaması, kol bağlantısız. Zırhta gri, dinozorda koyu yeşil, çizgilide düz krem yama | 8×14 = 112 | bozuk_G4_kite_yama_kol_portre.jpg |
| tahta araba × 7 sahne (yanımda ×3, avuç, temas ×3) × 14 kıyafet | bozuk | alttan gelen kolun manşeti panelin alt kenarından dışarı taşıyor | 7×14 = 98 | bozuk_G4_toycar_kol_cerceve_disi_ve_kite_yama_yan.jpg, bozuk_G4_temas_kopek_toycar_kol_cerceve_disi_cizgi_kopek.jpg |
| top / kitap / papatya × 8 kucak-dışı sahne | temiz (küçük şüphe) | eller alttan/yandan doğal geliyor. Manşetler giysiyle tam uymuyor: zırhta kumaş, montta ince düz, çizgilide düz krem (otomatik "kol-rengi" bunları işaretledi) | 3×8×14 = 336 | temiz_G4_yan_normal_top_kitap.jpg |
| portre × tahta araba | temiz | manşet daire çerçevenin içinde kalıyor | 14 | — |

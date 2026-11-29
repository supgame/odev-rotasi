# Avatar denetimi — 3. gün (29 Kas 2026)

Sayfa: `#/denetim` (tembel yüklenir, ayrı paket). `?g=G3&f=1` yalnız şüpheliler, `&v=ham` çerçevesiz ham çizim,
`&k=kelime+kelime` süzgeç, `&z=300` hücre boyu, `&run=1` açılınca denetler. Kod: `src/avatar/audit.ts`, `Denetim.tsx`.
Başsız tarama: `grup_denetle.sh G3 sonuc.json` (önce `vite build` + `vite preview --port 5207`). Ekran: `bak.sh`.

Renkler maskeyle boyandığı için şekli değiştirmez: şekil grupları her biçimin bir temsilcisiyle **eksiksiz** taranır
(G1 ayrıca 30 renkli şapkanın hepsiyle), her maske de yuvasının bütün renkleriyle bir kez (G7).

Otomatik kontroller (256 px'te, aynı birleşimin incelenen ekseni çıkarılmış "taban" hâliyle karşılaştırmalı):
tuvalin üst/yan kenarında kesilme, figür içinde yeni saydam boşluk, uzun düz kesik kenar, şapka altından taşan saçın
düz kesik üst kenarı (kanat), saçın şapka tepesinden çıkması, Elimde/temas kol renginin kıyafetle uyuşmaması,
eşyanın hiç çizilmemesi, maskenin katman dışına taşması ve rengin doyup patlaması.

## Sonuç tablosu

| Grup | Eksenler | Birleşim | İlk tarama şüpheli | Düzeltmeden sonra | Gözle bakınca gerçek bozuk (son) |
|---|---|---|---|---|---|
| G0 | bildirilen kombinler (eski/yeni) | 11 | 9 bozuk (gözle) | 0 | 0 — `ekran/01_eski_yeni.jpg` |
| G1 | 14 saç × 31 şapka (portre) | 434 | 40 (15 gerçek: afro kanadı) + bob/uzun saç köşesi gözle | 0 | 0 |
| G1s | 14 saç × 12 şapka biçimi × 3 sahne başı | 504 | 243 (≈230 şapka tepesi kesik, 6 saç tepesi kesik) | 0 | 0 |
| G2 | 14 saç × 8 gözlük × 12 şapka | 1344 | 0 | 0 | 0 |
| G3 | 14 saç × 14 kıyafet × 12 sahne | 2352 | 514 (kucakta yama kol, gri tişört omzu, tulum kol rengi) | 92 | 0 (92'si yanlış alarm, aşağıda) |
| G4 | 5 Elimde × 14 kıyafet × 12 sahne | 840 | 320 | 325 | 280 "gizli" (tasarım kararı, aşağıda) |
| G5 | 6 yüz × 3 kulak × 14 saç × 12 şapka | 3024 | 0 | 0 | 0 |
| G6 | 9 ifade × 6 ağız × 8 göz biçimi | 432 | 0 | 0 | 0 |
| G7 | 111 maske × yuvasının renkleri | 111 | 14 (renk doyması) | 14 | 0 (hafif düz parlama, kabul) |
| **Toplam** | | **9052** | | | |

## Bulunan bozukluklar ve ne yapıldı

| # | Bozukluk | Kaç birleşim | Neden | Yapılan |
|---|---|---|---|---|
| 1 | Afro + siperliksiz şapka (bere, kulaklıklı, kedi, ayı, taç, pilot): iki yana **kanat** gibi taşan, düz kesik saç (kullanıcının 28 Kas ekranındaki) | 15 renkli şapka × her sahne | Şapka satırının (190) altı tam afro çiziminden alınıyordu; afronun şapka-altı çizimi orada bambaşka | **Düzeltildi**: afro şapka altında kendi şapka-altı çizimini bütün kullanır (`WHOLE_UNDER_HAT`) |
| 2 | Bob, düz uzun, örgü, dalgalı, perçemli + dar şapka (kep, bere…): şapkanın iki yanında **köşeli basamak** | 5 saç × dar şapkalar × her sahne | Şapka-altı saç çizimi 190. satırda 16-30 px aniden genişliyor | **Düzeltildi**: alt parçanın dış köşesi kaynak koordinatında yuvarlanıyor (`TAPER`, yeni `sourceClip`) |
| 3 | Kucak v2 / Avuç v2 / eski kucakta **şapka tepesi tuvalden kesik** (taç, büyücü, kovboy, korsan…); afro, topuz, diken saçta saç tepesi kesik | ≈240 | Sahnede baş büyütülüp yukarı alınıyor | **Düzeltildi**: şapka/saç tepesi taşacaksa sahne alt-ortaya sabit hafifçe küçülür (`stageFor`), dokunma alanı ve tepki noktası da aynı oranda kayar |
| 4 | Eski kucak çizimi (tavşan: tişört/kapüşonlu dışı 12 kıyafet; kedi ve köpek: 14 kıyafet): **kollar kumaş yaması**, zırhta lacivert yama, ceket/eşofmanda kopuk parça; tulum/çizgili/formada pozun **gri tişörtü omuzdan** görünüyor | 12×14 + 14×14×2 ≈ 560 | Kol, kıyafetin küçük bir parçası gerilerek yapıştırılıyordu (zırhta 22 kat) | **Düzeltildi, gizlenmedi**: pozun kendi tişörtü (kollar dahil) kıyafetin kol rengine boyanıyor, gövde kıyafetten; yama yok. Uzun kollu kıyafetler kucakta kısa kollu görünüyor (çizim gelene kadar kabul) |
| 5 | Tulumla Elimde/temas/avuç: el kolu **mavi askı renginde** | 14 × 7 sahne | Sabit kol rengi askıdan alınmış | **Düzeltildi**: tulumun altındaki sarı tişört rengi; çizgili tişörte krem kol eklendi |
| 6 | Kucağımda seçiliyken **Elimde eşyası görünmüyor** | 280 | Kucak pozunda iki kol hayvanda; eşya çizimi yok | **Açık karar** (kullanıcıya): ya kucakta eşya yere/yana konur (yeni küçük çizim), ya dükkânda "Kucağımda seçiliyken eşya görünmez" notu. Şimdilik değişmedi |
| 7 | Platin/sarı/pembe saç tepesi, beyaz/limon mont, altın göz: renk doyup düz parlıyor | 14 maske | lum/ref yüksek bölgeler | Kabul (gözle bozuk değil, `ekran/09_renk_parlama.jpg`); istenirse ref ayarı |

## Yanlış alarm olarak kapatılanlar (gözle bakıldı, `ekran/08_kalan_suphe_gozle_temiz.jpg`)
- G3/G4 "kol-rengi" 115: çizgili tişörtün kolu krem; kıyafet örneği yeşil-krem şerit ortalaması olduğu için uyuşmuyor görünüyor.
- G3 "boşluk" 14: dalgalı uzun saç / afro ile saç ve kol arasındaki doğal açıklık.
- G3 "düz kesik" 8: köpek kucak + dinozor kapüşonunun kenarı.

## Gizlenen bir şey var mı
Hayır. Hiçbir birleşim gizlenmedi; hepsi kodla uyarlandı. Açık kalan tek şey #6 (karar bekliyor).

## Kalan (bu denetimin dışında, plan 3.-5. gün)
Kedi ve köpeğin kucak/temas sahneleri hâlâ eski stil çizim (yamasız ama eski usul); Elimde eşyaları iki el önde poz
şablonuna taşınmadı; dükkân kartı ile sahne hayvanı aynı çizimden değil. Bunlar yeni çizim ister.

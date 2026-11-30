# Akış A · Otomatik avatar denetimi

Denetim, çizimde görünen kusurları olası bulgu olarak işaretler. Görsel onay için ekran incelemesi gerekir. Uygulama mevcut bozuk çizimleri kullanır. WIP’teki piksel kontrolleri, `window.__denetim.probe` ve sınıf dökümü temel alındı.

Çizimler 256 px sahne tuvalinde incelenir. Saç ve ten, aynı pozun yeniden renklendirilmesiyle ayrılır. Şapkalı baş aynı ölçekteki şapkasız başla, pozdaki açık kol bölgesi ayaktaki giysinin koluyla karşılaştırılır. Eşya için el maskesiyle yakınlık, dolgusuz el şablonu ve eksik tutamak ölçülür. Hayvan katmanlarında temas çizimi ve kucak/v2 kompozitindeki örtüşmeler ölçülür. Maske denetimi irisin dışındaki renkli ve kopuk pikselleri sayar.

## Görsel etiketli örnekler

`kanit_A.mjs` dosyasında her birleşimin sahnesi, katalog değerleri, beklenen bulgusu ve ekran bağlantısı var. Ekran adı bir referans karoyu veya aynı kural için kaynak tabakayı gösterir. Bulgularda açıkça belirtilen renk ve sahne varyantları da ölçülmüştür. Her satırda başarı için **beklenen sınıfın kendisi** aranır. Bir birleşim iki farklı kusurun kanıtı olabilir. G7’de ölçüm birimi göz çiziminin maskesidir. Maske, renk paleti boyunca tekrar kullanılır.

| Sınıf | İlk WIP ölçümü | Son ölçüm | Görsel kaynak |
| --- | ---: | ---: | --- |
| `sac-kesik` · Düz kesik ve basamak | 5/5 | 10/10 (5 yatay, 5 dikey) | [Kovboy ve düz uzun saç](../telefon/G1/BOZUK_kovboy_straight_long_portre.png), [uzun saç, kovboy ve kep](../telefon/G2G5G6G7/G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg) |
| `ten-yama` · Alın ve şakakta yeni ten | 4/5 | 5/5 | [Başörtüsü ve dört şapka](../telefon/G2G5G6G7/G2_basortusu_sapka_duz_kesik_acik_alin.jpg), [geniş yüz](../telefon/G2G5G6G7/G5_basortusu_genis_yuz_sapkalar.jpg) |
| `kel-kafa` · Başlık açıklığından görünen kafa | 5/5 | 5/5 | [Taç ve yandan ayrılmış saç](../telefon/G1/BOZUK_tac_side_part_portre.png), [taç tabakası](../telefon/G2G5G6G7/G2_tac_kel_kafa_duz_kesik_sac.jpg) |
| `ince-cizgi` · Yarı saydam çizgi | 5/5 | 5/5 | [Kedi şapkası](../telefon/G1/BOZUK_uzunsac_cizgi_wavy_cat_portre.png), [kucak v2 ve kep](../telefon/G1/BOZUK_uzunsac_cizgi_kucakv2_wavy_cap.png) |
| `sac-blok` · Düz kenarlı arka saç | 5/5 | 5/5 | [Afro alt kenarı](../telefon/G2G5G6G7/G2G5_afro_arka_sac_duz_kesik_alt_kenar.jpg), [yan sahnede afro dikey kesik](../telefon/G3G4/bozuk_G3_afro_sol_dikey_kesik_yan.jpg) |
| `sac-dikis` · Yatay renk dikişi | 5/5 | 5/5 | [Siperlik ve afro](../telefon/G2G5G6G7/G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg), [korsan ve kep](../telefon/G2G5G6G7/G2_afro_korsan_kep_dikis_tac.jpg) |
| `sac-kanat` · Siperliğin yanlarında sivri saç uçları | — | 5/5 | [Dikenli saç ve büyücü şapkası](../telefon/G1/SUPHE_spiky_buyucu_portre.png), [G1 kural F](bulgu_G1.md) |
| `govde-kesik` · Panel içinde kesilen giysi | 5/5 | 5/5 | [Eski tavşan kucağı](../telefon/G3G4/bozuk_G3_kucak_tavsan_eski_cizim_kural.jpg), [dinozor giysisi ve köpek](../telefon/G3G4/bozuk_G3_kucak_kopek_dinozor_dikey_kesik.jpg) |
| `ciplak-kol` · Uzun kollu giyside çıplak önkol | 5/5 | 5/5 | [Kedi ve kapüşonlu](../telefon/G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg), [kucak kedi ve köpek](../telefon/G3G4/bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg) |
| `kopuk-manset` · Kopuk kol ya da manşet | 10/10 | 10/10 | [Temas ve köpek](../telefon/G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg), [portre ve uçurtma](../telefon/G3G4/bozuk_G4_kite_yama_kol_portre.jpg) |
| `havada-esya` · Elin tutmadığı nesne | 10/10 | 10/10 | [Tavşan ve tahta araba](../telefon/G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg), [civciv ve uçurtma](../telefon/G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg) |
| `hayalet-el` · Dolgusuz el silueti | 5/5 | 5/5 | [Kedi ve köpek](../telefon/G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg), [tavşan](../telefon/G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg) |
| `hayvan-katman` · Temas kolunun saçı veya hayvanın yüzü örtmesi | 5/5 | 6/6 | [Temas ve kedi](../telefon/G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg), [kucakta civciv](../telefon/G3G4/bozuk_G3_kucak_civciv_kisa_kol_uzun_giyside.jpg) |
| `cerceve-disi` · Panel dışına çıkan manşet | 5/5 | 5/5 | [Yanımda ve tahta araba](../telefon/G3G4/bozuk_G4_toycar_kol_cerceve_disi_ve_kite_yama_yan.jpg), [tahta araba ve köpek](../telefon/G3G4/bozuk_G4_temas_kopek_toycar_kol_cerceve_disi_cizgi_kopek.jpg) |
| `esya-ip-kesik` · Ayrık ip ve tutamak | 5/5 | 5/5 | [Kucakta uçurtma](../telefon/G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg) |
| `maske-goz` · Göz kapağı ya da beyazına taşma | 5/5 | 5/5 | [Alt kapak ve beyaz](../telefon/G2G5G6G7/G7_goz_rengi_alt_kapak_ve_beyaza_tasma.jpg), [telefonda üç renk](../telefon/G2G5G6G7/G7_goz_altin_kirmizi_mavi_telefon.jpg) |
| **Toplam beklenen bulgu** | **84/85** | **96/96** | |
| **Gözle temiz kontrollerde yanlış alarm** | **1/16** | **1/16 (%6,25)** | [Yanımda, top ve kitap](../telefon/G3G4/temiz_G4_yan_normal_top_kitap.jpg) |

Tek yanlış alarm, tilki yan sahnesinde tişört ve kitap birleşiminin manşeti. Otomatik ölçüm panel dışında 68 px ve 3 px derinlik buldu. Kaynak göz denetimi bu görünümü temiz kabul ediyor. Oran, seçili 12 avatar ile 4 maskenin sonuçlarından hesaplandı. Tam tarama için yanlış alarm oranı bilinmiyor.

Hayvan sınıfının altı etiketli örneği temas kolunun saçtan geçmesini ve civcivin çeneyi örtmesini sınar. Kucak/v2’de önkolun örtülmesine ilişkin bağımsız göz etiketi yok. Ayrı raporlanan `tepe`, `cerceve-kesik`, `gizli` ve `maske-tasma` için de beşer pozitif örnek bulunmuyor.

## Tam grup taraması

G8, saç × şapka biçimi × kıyafet × poz/hayvan sınıfı kesişimini kapsar. G4s, G4’teki Elimde × kıyafet × poz/hayvan sınıfı taramasına Elimde × saç × poz/hayvan sınıfı taramasını ekler. Yanımda pozunda normal, uzun ve iri hayvanlar temsil edilir. Temas ve kucak sahnelerinde farklı çizim kullanan hayvanlar ayrı taranır. G4a, katalogdaki 89 hayvanın 93 geçerli hayvan–poz çiftini beş Elimde eşyasıyla tarar.

Grup taraması tek başsız Chrome’da 192’şer birleşimle çalışır. Her sınıf, bir birleşim için en çok bir kez sayılır. Aynı birleşimde birden çok sınıf çıkabildiğinden sınıf toplamı şüpheli birleşim sayısını aşabilir.

```sh
npx tsc --noEmit
npx tsc -p tsconfig.app.json --noEmit
npx tsc -p tsconfig.node.json --noEmit
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --configLoader native --outDir dist --emptyOutDir
PORT=5213 node gelistirme/v3_denetim/kanit_A.mjs /tmp/akisA-final.json
PORT=5213 gelistirme/v3_denetim/grup_denetle.sh ALL /tmp/akisA-gruplar
```

Vite’ın varsayılan yapılandırma yükleyicisi ortak salt okunur `node_modules/.vite-temp` dizinine yazmayı denedi. `--configLoader native` ile aynı üretim derlemesi tamamlandı. Orkestratörün 5213 sunucusu kullanıldı.

| Grup | Birleşim/maske | Şüpheli | Süre (sn) |
| --- | ---: | ---: | ---: |
| G0 | 11 | 8 | 1 |
| G1 | 434 | 228 | 9 |
| G1s | 504 | 342 | 25 |
| G2 | 1.344 | 604 | 17 |
| G3 | 2.352 | 1.551 | 58 |
| G4 | 840 | 686 | 9 |
| G4s | 840 | 719 | 7 |
| G4a | 465 | 376 | 17 |
| G5 | 3.024 | 1.647 | 66 |
| G6 | 432 | 0 | 2 |
| G7 | 111 | 7 | 0 |
| G8 | 28.224 | 22.453 | 708 |
| **Toplam** | **38.581** | **28.621** | **919** |

Oturumun bellek zirvesi **2,87 GiB** (6 GiB cgroup sınırı). G8, 28.224 birleşimi yaklaşık 11,8 dakikada tamamladı. Çizim veya tarama hatası çıkmadı.

G1’de 228 şüpheli var. Önceki göz denetimi yaklaşık 95–100 bozuk tahmin etmişti. Tam ızgara yeniden etiketlenmediği için bu fark, seçili 16 örnekten hesaplanan yanlış alarm oranının genellenemediğini gösterir.

| Sınıf | G0 | G1 | G1s | G2 | G3 | G4 | G4s | G4a | G5 | G6 | G7 | G8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `sac-kesik` | 3 | 123 | 115 | 162 | 0 | 0 | 0 | 0 | 822 | 0 | 0 | 5.328 |
| `ten-yama` | 2 | 102 | 120 | 249 | 0 | 0 | 0 | 0 | 670 | 0 | 0 | 7.744 |
| `kel-kafa` | 1 | 14 | 42 | 112 | 0 | 0 | 0 | 0 | 252 | 0 | 0 | 2.352 |
| `ince-cizgi` | 1 | 44 | 59 | 128 | 0 | 0 | 0 | 0 | 288 | 0 | 0 | 3.004 |
| `sac-dikis` | 1 | 109 | 85 | 310 | 0 | 0 | 0 | 0 | 702 | 0 | 0 | 5.280 |
| `sac-blok` | 2 | 37 | 38 | 104 | 234 | 0 | 136 | 0 | 234 | 0 | 0 | 2.228 |
| `tepe` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `sac-kanat` | 0 | 7 | 6 | 16 | 0 | 0 | 0 | 0 | 36 | 0 | 0 | 336 |
| `cerceve-kesik` | 0 | 0 | 0 | 0 | 96 | 0 | 0 | 0 | 0 | 0 | 0 | 576 |
| `govde-kesik` | 2 | 0 | 168 | 0 | 490 | 175 | 70 | 5 | 0 | 0 | 0 | 5.880 |
| `ciplak-kol` | 2 | 0 | 168 | 0 | 1.064 | 185 | 0 | 0 | 0 | 0 | 0 | 12.768 |
| `kopuk-manset` | 1 | 0 | 0 | 0 | 756 | 112 | 112 | 89 | 0 | 0 | 0 | 9.072 |
| `cerceve-disi` | 0 | 0 | 0 | 0 | 0 | 294 | 294 | 267 | 0 | 0 | 0 | 0 |
| `havada-esya` | 0 | 0 | 0 | 0 | 0 | 280 | 280 | 20 | 0 | 0 | 0 | 0 |
| `hayalet-el` | 0 | 0 | 0 | 0 | 0 | 224 | 224 | 16 | 0 | 0 | 0 | 0 |
| `hayvan-katman` | 0 | 0 | 0 | 0 | 491 | 70 | 70 | 5 | 0 | 0 | 0 | 5.892 |
| `esya-ip-kesik` | 0 | 0 | 0 | 0 | 0 | 56 | 56 | 4 | 0 | 0 | 0 | 0 |
| `gizli` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `maske-goz` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 0 |
| `maske-tasma` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `hata` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Ekran doğrulaması

Denetim sayfasındaki G0 satırının taranan, şüpheli ve sınıf bazlı sayılarını JSON çıktısıyla karşılaştırdım. Sınıf süzgecinin `kel-kafa` işaretli hücreyi gösterdiğini doğruladım. Son derlemede ayrıca G8’in ilk ve son 12 birleşiminde bulgu ve ölçümlerin tam tarama çıktısıyla aynı olduğunu kontrol ettim.

G0 tabakasında gözlüklü üç zırh kombininde kapalı kollar yanlışlıkla işaretleniyordu. Gözlüksüz yüz ölçümü kullanıldığında üç `ciplak-kol` alarmı kalktı. Afro kombinindeki `sac-blok` bulgusu kaldı. [Önceki iki satır](/tmp/akisA-telefon/G0-tabaka.jpg) · [Sonraki iki satır](/tmp/akisA-telefon/G0-son.jpg)

Her kanıt sınıfından bir örneği ve kitap kontrolünü 300 CSS piksel ve 2× DPR ile `/tmp/akisA-telefon/` dizinine aldım. G0 tabakası da en çok dört hücreli dilimlerle alındı. Bu dosyalar oturumun geçici çıktılarıdır. Seçili ekranlar gözle karşılaştırıldı. G8’in 28.224 birleşiminin tamamı otomatik tarandı, gözle yeniden etiketlenmedi.

# Şapka partisi 2 (4 Ara 2026): yeni şapka şekilleri, dükkâna bol çeşit

Kullanıcı: "şapka ve kıyafet çeşidi ekle. mağazaya çeşit ekle bir sürü."
Bugün 30 şapka satırı var (11 şekil: cap, pom, earflap, cat, bucket, cowboy, wizard, pirate, crown, pilot, bear). 12 yeni şekil ekle; boyanabilenler renk varyantıyla dükkâna birden çok satır olarak girsin (mevcut `color` + `mask`/`ref` düzeni).

| şekil | ad (Türkçe) | renk varyantları (id sonu) | fiyat | not |
|---|---|---|---|---|
| beret | Fransız beresi | red, navy, black | 15 | yana yatık yumuşak bere, saçın üstüne oturur, siperliksiz |
| straw | Hasır güneş şapkası | cream (krem kurdeleli), pink (pembe kurdeleli) | 20 | geniş kenarlı hasır, kurdele boyanır, hasır sabit renk |
| bow_band | Fiyonklu saç bandı | pink, red, purple, turquoise | 10 | ince bant + yanda büyük fiyonk; açık taç gibi saçın ÜSTÜNDE durur, saçı kesmez |
| flower_crown | Çiçek taç | (tek) | 30 | papatya/gül karışık çelenk, açık taç gibi saç üstünde |
| party | Parti külahı | blue, pink, yellow | 20 | puantiyeli küçük külah, tepede ponpon, hafif yana |
| chef | Aşçı şapkası | (tek) | 35 | beyaz kabarık aşçı şapkası |
| fire | İtfaiyeci kaskı | (tek, kırmızı) | 45 | arkası uzun kask, önde altın arma (yazısız) |
| grad | Mezuniyet kepi | black, navy | 40 | kare tepe, püskül yana sarkar |
| viking | Boynuzlu miğfer | (tek) | 50 | gümüş miğfer, iki krem boynuz, kaş üstünde biter |
| bunny | Tavşan kulaklı bere | white, pink, gray | 30 | bear/cat beresinin kardeşi, uzun dik kulaklar |
| bike | Bisiklet kaskı | red, blue, green | 25 | havalandırma delikli kask, çene kayışı ince |
| sailor | Denizci şapkası | (tek, beyaz-lacivert) | 30 | yuvarlak beyaz denizci şapkası, lacivert bant |

Toplam ~28 yeni dükkân satırı. Bir şekil gerçekten düzgün çıkmıyorsa (saç×şapka denetiminde düzeltilemeyen taşma) onu katalogdan çıkar, yanıtında hangisi ve neden diye yaz; bozuk eşya dükkâna girmez.

## Yöntem
- `NOTLAR.md` "Faz 2 · Şapkalar ve gözlükler", "Faz 8 · Kulak, saç ve şapka" ve "Saç partisi 2" bölümlerini oku; mevcut hattı (`faz2_katmanlari_hazirla.py`, `katmanlari_hazirla.py`, `paketle.py`, `bas/uret.py`, `head.ts` şapka oturma/kesme maskeleri, `_cut` ve `back` katmanları) aynen kullan. Önce hangi betiğin hangi çıktıyı ezdiğini çıkar; mevcut 30 şapkanın ve 23 saçın çıktısı bayt bayt değişmesin (değişirse nedenini NOTLAR'a yaz).
- Her şekil built-in image_gen ile, Faz 2'deki istem kalıbı ve aynı taban portre + stil referansıyla. Boyanacak bölge ayrı ayıklanabilir renkte çizdirilsin (Faz 2 nasıl yaptıysa). Ham PNG'ler `kaynak/imagegen/sapka2/`, ana kopyalar `kaynak/hat/`. Çizim sayısını az tut: renk varyantları maske boyamasıyla, ayrı çizimle değil. **GPT Astra kullanma**, bu oturumun modeliyle çiz.
- Her şapka için şapka-altı saç davranışı (tuck/puff, kesme maskesi, kulak üstü) `bas/uret.py` ve `head.ts` kurallarına göre; açık taç tipi (bow_band, flower_crown) tam saçın üstünde. Kulakları örten şapka varsa (yok sayılıyor, viking/fire kontrol et) kulak katmanı kuralına ekle.
- Kod: `src/avatar/catalog.ts` PRICE (gerekirse), manifest; `src/avatar/gender.ts` önerilenler: erkeğe beret, fire, viking, bike, sailor, grad; kıza bow_band, flower_crown, straw, bunny, party, beret; `audit.ts`/`Denetim.tsx` şapka listesi tutuyorsa yenileri ekle. Supabase dükkân satırları yeni geçiş `supabase/migrations/0019_sapka_partisi_2.sql` (0018 biçiminde, `on conflict do nothing`), veritabanına uygulama.
- Kucak, uzanma, Elimde pozlarında başla birlikte doğru durmalı (baş katmanları aynı dönüşümü alıyor mu, saç partisi 2'deki gibi doğrula).

## Kabul
- `kaynak/onizleme_sapka2.png` kontakt kâğıdı: 12 şekil × saçlar (kısa düz, buzz, afro, uzun kıvırcık, yarım topuz, ibik, başörtüsü, iki yandan kuyruk) × (açık/koyu ten) × 2 yüz şekli, 128 px; bir satır da tüm renk varyantları. Kendin bak: şapkadan fırlayan saç, alında kel boşluk, kulak kesiği, dikiş, ayıklama renk kalıntısı varsa düzelt ve yeniden üret.
- Yüz, gövde, kulak, saç katmanları ve diğer yuvalar değişmez.
- `npm run build` ve `npm run lint` temiz (mevcut uyarı sayısı artmasın).
- Bitince `NOTLAR.md`'ye "Şapka partisi 2" bölümü (istemler, kararlar, yeniden üretim sırası) ekle, `sapka2.bitti` dosyasını oluştur.

Tarayıcı açma, commit atma.

# Saç partisi 2 (4 Ara 2026): yeni saç stilleri, ağırlık erkek saçında

Kullanıcı: "saç stili ekleyelim. erkekler için saçlar da olsun."
Bugün 14 saç var; erkeğe uygun yalnız kısa düz, yandan ayrık, kirpi, kıvırcık, afro. Yeni 9 stil ekle.

| id | ad (Türkçe, katalogda görünen) | fiyat | not |
|---|---|---|---|
| hair_buzz | Asker tıraşı | 0 | kafaya yakın kısacık, alın çizgisi belli, kulaklar tamamen açık |
| hair_fringe | Kâküllü kısa | 0 | düz kesik kâkül kaşın biraz üstünde, yanlar kulak üstünde biter |
| hair_quiff | Kabarık perçem | 10 | önde yukarı-arkaya taranmış kabarık perçem, yanlar kısa |
| hair_mohawk | İbik | 15 | tepede ortada ön-arka şerit, yanlar çok kısa (deri değil, kısa saç tonu) |
| hair_messy | Dağınık kısa | 10 | rüzgârlı, uçları farklı yönlere bakan kısa saç |
| hair_wavy_medium | Dalgalı orta boy | 10 | kulak memesi hizasına inen gevşek dalgalar, kulakları kısmen örter |
| hair_pigtails | İki yandan kuyruk | 10 | iki alçak yan kuyruk omuza düşer (topuz ve örgüden farklı) |
| hair_half_up | Yarım topuz | 10 | uzun düz saç, tepede küçük topuz |
| hair_curly_long | Uzun kıvırcık | 10 | omuz altına inen bol kıvırcık uzun saç |

## Yöntem (Faz 1 hattı, bugünkü düzene uyarlanmış)
- Her stil built-in image_gen düzenlemesiyle: `NOTLAR.md` "Faz 1" bölümündeki istem kalıbı, aynı taban portre (`kaynak/imagegen/base.png`) ve stil referansı; saç turkuaz-mavi çizdirilir, `katmanlari_hazirla.py` mantığıyla hizalanıp gri katman + maske çıkarılır. Ham PNG'ler `kaynak/imagegen/`, ana kopyalar `kaynak/hair/`.
- Şapka altı varyantı (`frontUnderHat`, gerekiyorsa `back`/`backUnderHat`), dolgu (`sac_dolgu.py`), kulak köprüsü (kulağı örtenler için `sac_kulak_onar.py` STYLES), `bas/uret.py` SAC tablosuna satır (tuck/puff seçimi; ibik ve kabarık perçem için şapka altında nasıl davranacağına kendin karar ver, şapka tepesinden saç fırlamasın) ve `paketle.py`; manifest'e ekle. Bu betiklerin bugünkü sırasını ve hangisinin hangi çıktıyı ezdiğini önce oku; mevcut 14 saçın çıktısı bayt bayt değişmesin (değişiyorsa nedenini NOTLAR'a yaz).
- Kod: `src/avatar/catalog.ts` fiyatlar, `src/avatar/head.ts` COVERED_EARS (kulağı örtenler), `src/avatar/gender.ts`: erkek başlangıç havuzuna buzz, fringe, messy; erkek önerilenlere 6 erkek stili; kız önerilenlere pigtails, half_up, curly_long (wavy_medium ikisinde de önerilsin). `audit.ts`/`Denetim.tsx` bir saç listesi tutuyorsa yenileri ekle.

## Kabul
- `kaynak/onizleme_sac2.png` kontakt kâğıdı: 9 yeni saç × (açık ve koyu ten) × (şapkasız, kep, bere/pom, taç, kovboy) × 2 yüz şekli, 128 px; bir satır da 96 px'te 4 saç rengiyle. Kendin bak: kulak kesiği, alında kel boşluk, şapkadan taşan saç, yanakta düz kesik, dikiş, turkuaz kalıntı varsa düzelt ve yeniden üret.
- Yüz, gövde, kulak katmanları ve diğer yuvalar değişmez. Saçlar v2 gövdesi ve kucak/uzanma pozlarında başla birlikte doğru durur.
- `npm run build` ve `npm run lint` temiz.
- Bitince `NOTLAR.md`'ye "Saç partisi 2" bölümü (istemler tablosu, karar notları) ekle, `sac2.bitti` dosyasını oluştur.

Tarayıcı açma, commit atma.

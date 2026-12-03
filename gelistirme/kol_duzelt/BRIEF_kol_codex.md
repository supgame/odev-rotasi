# Uzanan kol düzeltmesi (Codex Sol, 3 Ara 2026)

Çalışma yeri: bu worktree (dal `kol-duzelt`, main `7c5c64e`). Canlı site şu an bozuk kolla yayında; bu dal düzeltmedir.

## Sorun (kullanıcı çok kızgın, haklı)
`kullanici_sikayet_unicorn.png` bak: unicorn sahnesinde çocuğun uzanan kolu omuzdan çıkan kısa bir kütük; üst kol, dirsek, önkol YOK, el doğrudan omuza yapışık gibi. `mevcut_kol_katmanlari.png`: bugünkü "kol" = minicik bir kol ağzı parçası (`pose/contact/<hayvan>-<kıyafet>-sleeve.webp`) + havada bir el (`*-short-hand`/`*-long-hand`), `companionContact.ts` `fitArm` ile ölçeklenip taşınıyor. Bu yapı Akış T'de kedi/köpeği gövde dibinde sevmek için yapılmıştı; hayvan uzakta/yukarıda olunca kol yok oluyor. Aynı bozukluk şu türlerde canlıda: **köpek, fil (parti 2), at, unicorn, T-Rex, Kuromi (parti 3)**, ayrıca contact kolunu kullanan başka sahne varsa (kedi/tavşan/civciv temas, `pose/hero/*`) onlar da. Hepsini bul ve listele.

## İstenen: gerçek, eklemli uzanan kol
- Kol çocuğun sağ omzundan (izleyicinin sağı) çıkar: **üst kol** omuzdan aşağı-dışa iner, **dirsek** okunur (hafif bükük), **önkol** hayvana doğru uzanır, **el** hayvana dokunur. Orantı çocuk gövdesine göre gerçekçi: omuzdan bileğe kol boyu, çocuğun baş yüksekliğinin ~1.1-1.4 katı; üst kol ve önkol kalınlığı gövdedeki diğer omuz/kol genişliğiyle uyumlu; el boyu yüzün ~%40'ı civarı (bugünkü el boyu iyi, koru).
- Kol kıyafetle sürekli: omuzdaki kol ağzı gövdeye kesiksiz bağlanır (dikiş/boşluk/çift kontur yok). Kısa kollu kıyafetlerde (tişört, çizgili, forma, vb.) kumaş dirsekten önce biter, gerisi ten rengi kol; uzun kollularda kumaş bileğe kadar, manşetle biter. 14 kıyafetin her biri kendi rengi/deseni/dokusuyla (astronot, şövalye, dinozor, süper kahraman, doktor, mont dahil). Ten rengi 5 tenin hepsinde eldeki ten ile aynı.
- Yöntem senin kararın, ama bir tane çizim yöntemi seç ve hepsine uygula. Öneri: türe göre hedef noktası (el konumu) verilen 2 kemikli (üst kol + önkol) basit IK; her kıyafet için üst kol/önkol "tüp" dokusu + manşet, `gelistirme/avatar_uretim/v2_kiyafet/uyarla.py` gibi kıyafetin kendi görselinden türetilerek; kontur stili (koyu sıcak kahve, yumuşak mat boyama) çocuk çizimiyle aynı. Gerekirse ImageGen ile bir referans kol (tişört ve uzun kol) çiz, ama 14 kıyafeti kodla türet.
- Her türde el hedefi: köpek patisi, fil hortum ucu, at/unicorn burnu, T-Rex minik kolu, Kuromi eli. El hedefi yükseldikçe kol doğal açılmalı (dirsek aşağıda kalır, omuz kalkmaz). Sahneyi küçültmek gerekirse küçült ama çocuk diğer sahnelerdeki yerinde kalsın (parti 2 dersi), kart kenarından hiçbir şey taşmasın.
- Diğer kolun (izleyicinin solu) durumu: bugün kart altında kesik; gövdeyle doğal görünmeye devam etsin, bozma.
- Tepki kareleri (dokunma animasyonları) de yeni kolla aynı; hayvan sıçrayınca el havada doğal kalsın.

## Doğrulama
- Python/PIL tabakaları `gelistirme/kol_duzelt/kontrol/`: (1) her tür × 14 kıyafet, gerçek ana kart kırpımında (`Avatar.tsx` + ana sayfa kartı maskesi), hücre ≥ 280 px; (2) her tür × 5 ten × (kısa, uzun saç, başörtüsü); (3) eski/yeni yan yana. Kendi gözünle bak: **kolun omuzdan ele kesintisiz olduğu, dirseğin göründüğü, kolun gövdeden kopuk/kütük durmadığı** her hücrede doğru olmalı. Otomatik ölçü de koy: omuz→bilek uzunluğu / baş yüksekliği oranı, ve kol pikselinin gövde pikseline bitişikliği; her hücre için `kontrol/olcum.json`.
- `npx tsc --noEmit` ve `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --configLoader runner --outDir dist --emptyOutDir` temiz.
- Telefon boyu tarayıcı kontrolünü orkestratör (Claude) yapacak ve her türü en az 4 kıyafette gözle bakacak; yarım iş geri döner.

## Kayıt ve kurallar
Not: `gelistirme/kol_duzelt/akis_kol.md` (seçilen yöntem → dosyalar → etkilenen sahneler listesi → kalan/şüpheli). Bellek 6 GiB altında, ağır işleri sırayla. Tarayıcı açma, commit atma, push yok. Kol dışındaki şeylerin (hayvan çizimleri, kucak/avuç/omuz sahneleri, portre) görünümünü bozma; satın alımlar/`equipped` değişmesin. Uydurma sonuç yazma. Son mesaj ≤8 satır: ne yaptın, neyi göremedin.

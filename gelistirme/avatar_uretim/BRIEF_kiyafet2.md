# Kıyafet partisi 2 (4 Ara 2026): 12 yeni kıyafet, her pozda tam

Kullanıcı: "şapka ve kıyafet çeşidi ekle. mağazaya çeşit ekle bir sürü."
Bugün 14 kıyafet var. 12 yeni ekle. Şapka partisi 2 bu briften önce bitti (`sapka2.bitti`); onun çıktısını bozma.

| id | ad (Türkçe) | boyanır mı | fiyat | not |
|---|---|---|---|---|
| clothes_knit_sweater | Örgü kazak | evet | 20 | kalın örgü dokulu, yakada ve kolda ribana, önde basit kar tanesi deseni (desen sabit renk) |
| clothes_denim_jacket | Kot ceket | hayır (kot mavisi) | 30 | içinde beyaz tişört, düğmeli ön, göğüs cepleri |
| clothes_plaid_shirt | Kareli gömlek | evet | 20 | oduncu kareli düğmeli gömlek, kollar dirseğe kadar |
| clothes_pajama | Yıldızlı pijama | evet | 15 | yumuşak pijama üstü, küçük sarı yıldızlar, biyeli yaka |
| clothes_raincoat | Yağmurluk | evet | 25 | parlak yağmurluk, iri düğmeler, kapüşon arkada inik |
| clothes_dress | Fırfır yakalı elbise | evet | 25 | kolsuz değil, kısa fırfır kollu elbise üstü, beyaz yuvarlak yaka |
| clothes_vest | Yelek ve gömlek | evet (yelek) | 25 | beyaz gömlek üstüne düğmeli yelek, papyon yok |
| clothes_basketball | Basketbol forması | evet | 25 | kolsuz atlet forma, yazısız sade numara yerine yıldız; kollar çıplak ten (ten maskesi doğru boyansın) |
| clothes_firefighter | İtfaiyeci ceketi | hayır | 50 | koyu hardal ceket, sarı-gri reflektör şeritler (itfaiyeci kaskıyla takım) |
| clothes_chef | Aşçı ceketi | hayır (beyaz) | 40 | çift sıra düğmeli beyaz aşçı ceketi, boyunda kırmızı fular (aşçı şapkasıyla takım) |
| clothes_pirate | Korsan kıyafeti | hayır | 45 | çizgili gömlek üstüne açık yaka uzun kahve ceket, kemer (korsan şapkasıyla takım) |
| clothes_princess | Prenses elbisesi | evet | 55 | kabarık kısa kollu, göğüste küçük taşlı süs, parıltı (taçla takım) |

Bir kıyafet bir pozda gerçekten düzgün çıkmıyorsa onu katalogdan çıkar ve yanıtında yaz; yarım kıyafet dükkâna girmez. (Kural: düzgün çizimi olmayan kombin çocuğa gösterilmez.)

## Yöntem
- Önce mevcut 14 kıyafetin her poz için hangi dosyalara sahip olduğunu çıkar: `public/av/clothes/`, `public/av/pose/v2/` (kucak), `public/av/pose/contact/` (hayvan temas: tür × kıyafet sleeve/mask/torso), `public/av/pose/reach/` (uzanma), `public/av/held/` (Elimde, `poses.json`/`art.json`), kart görselleri (`*-card*`), `companionContact.ts` renk tablosu vb. Yeni her kıyafet bunların **hepsine** sahip olmalı. `NOTLAR.md`'deki "Faz 3", "Kucak pozunda uzun kol…", "Avatar v2 · 2. gün", "Hayvan partisi 1-3", "Uzanma pozu", "Elimde v2" bölümleri ve `v2_kiyafet/uyarla.py`, `../kol_duzelt/uret.py`, `../elimde_v2/uret.py`, `../hayvan_parti/` betikleri hattın tarifidir; aynen yeniden kullan, kopya hat yazma.
- Düz gövde çizimi built-in image_gen ile, Faz 3'teki istem kalıbı ve aynı taban gövde + stil referansıyla; boyanan bölge ayıklanabilir renkte. Poz türetmeleri mümkünse mevcut kod türetmesiyle (uzanma ve Elimde'de 14 kıyafet nasıl türetildiyse); ImageGen gerekiyorsa çizimi az tut. Ham PNG'ler `kaynak/imagegen/kiyafet2/`. **GPT Astra kullanma**, bu oturumun modeliyle çiz.
- Mevcut 14 kıyafetin ve tüm diğer yuvaların çıktısı bayt bayt değişmesin (SHA-256 ile doğrula; değişirse nedenini NOTLAR'a yaz).
- Kod: manifest, `catalog.ts` PRICE (gerekirse), `gender.ts` önerilenler (erkek: denim_jacket, plaid_shirt, vest, basketball, firefighter, pirate; kız: dress, princess, knit_sweater, raincoat, pajama; chef ikisinde), `audit.ts`/`Denetim.tsx` kıyafet listesi tutuyorsa yenileri. Supabase satırları `supabase/migrations/0020_kiyafet_partisi_2.sql` (0018 biçiminde), veritabanına uygulama.

## Kabul
- `kaynak/onizleme_kiyafet2.png` kontakt kâğıdı: 12 kıyafet × (yanımda, kucak: tavşan/kedi/köpek, uzanma, Elimde: top ve kitap) × (açık/koyu ten) × 3 kıyafet rengi (boyananlarda), 128 px. Kendin bak: kesik kol, yapıştırma yama, yanlış yerde ten, boyun dikişi, kıyafet rengi taşması, ayıklama renk kalıntısı varsa düzelt ve yeniden üret.
- Saç, şapka (şapka partisi 2 dahil), yüz katmanları değişmez; kapüşonlu/yağmurluk arkası saçla çakışmıyor.
- `npm run build` ve `npm run lint` temiz (mevcut uyarı sayısı artmasın).
- Bitince `NOTLAR.md`'ye "Kıyafet partisi 2" bölümü (istemler, kararlar, yeniden üretim sırası) ekle, `kiyafet2.bitti` dosyasını oluştur.

Tarayıcı açma, commit atma.

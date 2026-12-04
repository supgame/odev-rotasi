# Erkeksi yüz parçaları (4 Ara 2026 gece)

Kullanıcı: "göz türlerinin falan çoğu kızsı duruyor. bütün bunlar ve alt sekmelerini erkeksi şeyler de ekle, ya da olanları düzenle."
Dükkânda Görünüşüm > Yüz altındaki yuvalar: fshape, face (ifade), mouth, nose, brow, eshape, eyes, ears, cheek (`src/student/Shop.tsx`, `src/avatar/catalog.ts` FACE_ITEMS). Bugün eshape'lerin çoğu kirpikli/iri parlak; erkeğe uygun yalnız "Sade göz" ve "Sade badem göz".

## Eklenecekler (hepsi bedava, 0 yıldız; mevcutlar silinmez, id'leri değişmez)
| yuva | id | ad | tarif |
|---|---|---|---|
| eshape | eshape_sharp | Keskin göz | kirpiksiz, üst kapak düz ve hafif çekik, kararlı bakış |
| eshape | eshape_bold | Cesur göz | kirpiksiz, kalın üst çizgi, biraz kısık, "havalı" |
| eshape | eshape_small | Küçük gülen göz | kirpiksiz, küçük yuvarlak, alt kapakta hafif gülme kıvrımı |
| eshape | eshape_plain_gentle, eshape_plain_sparkle, eshape_plain_upturned | Sade yumuşak / Sade iri / Sade çekik göz | mevcut yumuşak, iri parlak, uçları yukarı gözlerin kirpikleri kırpılmış hali (`kirpiksiz_goz.py` yöntemi, çizim yok) |
| brow | brow_angled | Kararlı kaş | iç uçları hafif aşağı, kalın, köşeli |
| brow | brow_thick_flat | Gür düz kaş | gür, düz, kalın |
| brow | brow_scar | Çizikli kaş | kalın düz kaş, birinde küçük çentik (çizgi film kahramanı) |
| mouth | mouth_grin | Yan sırıtış | dişleri az görünen yamuk sırıtış |
| mouth | mouth_confident | Kendinden emin | kapalı, bir köşesi yukarı, küçük |
| cheek | cheek_bandaid | Yara bandı | yanakta çapraz küçük yara bandı (çocuksu, sevimli değil "yaramaz") |
| cheek | cheek_dirt | Toz lekesi | burun ve yanakta hafif toprak lekesi, macera havası |

- Çizim gereken her şey built-in image_gen ile, mevcut göz/kaş/ağız/yanak çizimlerinin istem kalıbı ve aynı taban yüzle (`NOTLAR.md` "Faz 8 · Göz, kaş ve burun" ve "Faz 6/7" bölümleri, `faz8_yuz_ozellikleri.py`, `goz_katmani.py`, `kirpiksiz_goz.py`). Gözler mevcut gözler gibi tam takım: katman, maske, `_closed`, `_empty`, `_iris`, `_open`, `refs.json`; bakış (iris kayması) ve göz kırpma çalışmalı. **GPT Astra kullanma.**
- Her yeni parça bütün yüz şekilleri (6), ten (5), ifadeler (9), gözlükler ve kucak/temas/uzanma/Elimde sahneleri ile doğru otursun. Yara bandı ve toz yanak katmanı gibi boyanmasın ama gözlükle çakışmasın.
- `src/avatar/gender.ts`: erkek başlangıç havuzu eshape → [eshape_plain, eshape_plain_almond, eshape_sharp, eshape_small, eshape_plain_gentle], brow → [brow_straight, brow_bold, brow_thick_flat, brow_angled]; erkek önerilenlere bütün yenileri ekle. Kız tarafı değişmez.
- Supabase: bu yuvalar `BACKEND_GATED_FACE_SLOTS`/shop_items ile nasıl çalışıyor bak; satır gerekiyorsa `supabase/migrations/0021_erkeksi_yuz.sql` (0018 biçiminde, `on conflict do nothing`), uygulama.
- Mevcut bütün grafik dosyalarının SHA-256'sı değişmesin.

## Kabul
- `kaynak/onizleme_erkeksi_yuz.png`: her yeni parça × 6 yüz şekli × (açık/koyu ten) × (gözlüksüz, güneş gözlüğü, yuvarlak gözlük), 128 px; bir satır da göz kırpma (kapalı) ve sağa/sola bakış. Gözle bak, dikiş/kalıntı/kayma varsa düzelt.
- `npm run build`, `npm run lint` temiz (uyarı sayısı artmasın).
- `NOTLAR.md`'ye "Erkeksi yüz" bölümü, `erkeksi_yuz.bitti`.

Tarayıcı açma, commit atma. `src/index.css`, `src/student/*.css` ve `src/ui/` dosyalarına dokunma (aynı anda başka biri tasarım yapıyor).

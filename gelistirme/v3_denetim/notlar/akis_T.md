# Akış T · Kedi, köpek ve tavşan temas kolu

14 kıyafet × 3 sahnenin 42 önce/sonra çifti, omuz ve manşet açıkta kalacak şekilde kısa saçla birleştirildi. Her hücre etiket dâhil 304 px. Pillow, sahne katmanlarının yerleşimini ve panelin alt köşelerini yeniden kuruyor. Yüz ve renkler temsili. Uzun dalgalı saç için üç ek karşılaştırma var. [Önce/sonra tabakası](../telefon/T/tabaka.png), [uzun saç tabakası](../telefon/T/sac_tabaka.png), [once/](../telefon/T/once/), [sonra/](../telefon/T/sonra/)

| Kural | Önce | Sonra | İncelenen kapsam |
|---|---|---|---|
| Omuz gövdeye, manşet bileğe bağlanır | [Köpek · eşofman](../telefon/T/once/dog_tracksuit.png) | [Köpek · eşofman](../telefon/T/sonra/dog_tracksuit.png) | 42 çift. 256 px alfa maskelerinde iki birleşim de 42/42. |
| Uzun kolluda kıyafet kumaşı bileğe kadar uzanır | [Kedi · kış montu](../telefon/T/once/cat_winter_coat.png) | [Kedi · kış montu](../telefon/T/sonra/cat_winter_coat.png) | 10 uzun kollu × 3 sahne. Boyanabilir kumaş, ayaktaki maske ve renk referansını kullanır. Sabit kumaşın rengi kaynak çizimden gelir. |
| Kısa kolluda kumaş manşetten sonra ten önkol görünür | [Tavşan · çizgili tişört](../telefon/T/once/rabbit_striped_tee.png) | [Tavşan · çizgili tişört](../telefon/T/sonra/rabbit_striped_tee.png) | 4 kısa kollu × 3 sahne. Tişört, salopet, çizgili tişört ve forma. |
| Omuz ile el öndeki saçın arkasında kalır, el hayvana değmeye devam eder | [Uzun saç · sol sütun](../telefon/T/sac_tabaka.png) | [Uzun saç · sağ sütun](../telefon/T/sac_tabaka.png) | Üç görsel çift ve 14 saç × 42 birleşimin alfa maskeleri. Dalgalı uzun saç kolun büyük kısmını örtüyor. İncelenen maskelerde temas noktasında görünür el kaldı. |

[P yaklaşımındaki](../../avatar_uretim/v2_kiyafet/uyarla.py) kaynak kumaşı poza taşıma fikri kullanıldı. Üç hayvanın el açısı farklı. [Üretici](../../avatar_uretim/temas_kolu/uyarla.py) 14 gövde, üç bilek açısında 42 kol, boyanabilir kolların maskeleri ve kısa/uzun kol için altı el katmanı çıkarıyor. Mont dilimleri, eşofman şeridi, kazak örgüsü ve zırh plakaları kaynak kumaştan örnekleniyor. Ayaktaki sarkan sağ kolun kumaşı ve altındaki ten, temas sahnesinde kırpılıyor. Hayvan tabanda, gövde/kol/el önde, saç önü bunların üstünde çiziliyor. Tepki animasyonu yalnız hayvanı oynatıyor. Galerinin eski poz karşılaştırması eski çizimleri kullanıyor.

Kayıtlı [G3](../birlesik/denetim2/G3.json) öncesinde her sahnede 196 kopuk manşet ve 140 çıplak kol bulgusu var. Kedi, köpek ve tavşanda saç örtülmesi sırasıyla 83, 70 ve 71. [G8](../birlesik/denetim2/G8.json) aynı birleşimleri ek eksenlerle tarıyor. Yeni denetim, temas manşetini çocuğun koordinatlarında ölçüyor ve omuz/manşet sürekliliğini alfa maskelerinden denetliyor.

`npx tsc --noEmit`, uygulama ve Node TypeScript kontrolleri, `git diff --check` ve briefteki Vite derlemesi geçti. Vite, `runner` için kullanımdan kaldırma bildirimi verdi. Node’da 42 temas katman listesi ve 140 kapsam dışı birleşim doğrulandı. Kapsam dışı örnekler portre, kucak/avuç v2, yan ve Elimde sahnelerini kapsıyor.

**Kalan** · Güncel G3/G8 taraması, telefon tarayıcısındaki yerleşim ve hareketli temas noktası orkestratörün `localhost:5214` kontrolünde.

Görselleri yeniden üretmek için depo kökünde sırasıyla `python gelistirme/avatar_uretim/temas_kolu/uyarla.py` ve `python gelistirme/v3_denetim/telefon/T/render.py` çalıştırılır.

## Orkestratör kontrolü (2 Ara, Claude)
Tarayıcı taraması (localhost:5214): G3 ve G8'de `kopuk-manset` 0'a, `hayvan-katman` 0'a indi (önce G3'te 588 / 224). Kalan: köpek/tavşan + wavy_long'da 20 `ciplak-kol` (G3), telefon boyunda gözle bakıldı, kol kumaş, yanlış alarm. `cerceve-kesik` yan/temas sahnelerinde önceden de vardı (saç kenarı). Mont+köpek, zırh+kedi, tişört+tavşan, wavy_long+mont köpek/kedi gözle temiz. JSON: `../birlesik/denetim3_G3.json`, `denetim3_G8.json`.

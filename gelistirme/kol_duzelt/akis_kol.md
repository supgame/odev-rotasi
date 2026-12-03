# Uzanan kol · 3. tur

`reach-low` ile `reach-mid`, kucak tişörtünü referans alan iki ImageGen çiziminden üretildi. Yuvarlak omuz, dirsek, bilek, avuç ve koyu dış çizgi aynı çizilmiş siluetten geliyor. [İstemler](../avatar_uretim/NOTLAR.md#uzanma-pozu-3-ara) ve [ham çıktılar](kontrol/imagegen_ham/) saklandı. Her iki pozda da ilk çizim kullanıldı.

`uret.py`, kucak ve avuç pozlarında kullanılan `v2_kiyafet/uyarla.py` yordamlarıyla ayaktaki 14 kıyafetin yaka, desen, dikiş ve kumaşını çizilmiş poza taşır. Dört kısa kollu dirsekten önce bitiyor. Uzun kollularda çizilmiş önkol bileğe dek kumaşla kaplı. Manşet ve mont dilimleri önkolun üzerinde, pelerin omuz ve göğüste. Ten ile boyanabilir kumaş ayrı maskeler kullanıyor. İkinci turdaki çocuk kutuları, hayvan ölçekleri ve kayıtlı poz kimlikleri korunuyor. İki kemikli kol betiği ve ürettiği katmanlar çalışma ağacından çıkarıldı.

Filin önceki sola uzanan hortumu yeni elin ters tarafında kalıyordu. Fil referansından hortumu sağa kıvrılan bir çizim üretildi ve önceki gövde yüksekliğine kaydedildi. Hortum ucunun hareketi iki tepki karesinde yerel. Bu sahnede fil çocuk katmanının arkasında. Kedi ve tavşanın iki yeni tepki karesi, temas noktasına yakın bir eksende mevcut hayvan çizimini hafifçe döndürüyor.

## Görsel kontrol

[Ana karşılaştırma](kontrol/hepsi_eski-yeni.png) solda `7c5c64e`, sağda üçüncü tur tişört sahnelerini gösteriyor. Sekiz sahnede omuz yuvarlak biçimde gövdeye bağlanıyor. Açık elin görünürlüğünü temas eden hayvanın pati, burun veya hortum örtüşmesi belirliyor.

| Tür | Eski/yeni tişört | 14 kıyafet paftası | 5 ten × 3 saç paftası | Tepki paftası |
| --- | --- | --- | --- | --- |
| Köpek | Omuz yuvarlak, kol gövdeyle kesintisiz. Pati avucun bir kısmını örtüyor. | Omuz çizgisi sürüyor. Uzun kolda dirsek ve manşet bağlı, pati avucun üstünde. | Açık avuç beş tende boyanıyor. Uzun saç omzun bir bölümünü örtüyor. | Pati oynarken omuz ve el sabit. |
| Fil | Omuz yuvarlak, dirsek okunuyor. Açık el hortum ucuyla kısmen örtüşüyor. | Montun dilimleri, astronot kolu ve zırh dirsekten bileğe devam ediyor. Avuç hortumun önünde. | Açık elde ten rengi korunuyor. Uzun saç ve başörtüsü omuzun bir kısmını örtüyor. | Hortum ucu hareket ediyor. Açık avuç gövdeyle aynı yerde kalıyor. |
| At | Yuvarlak omuzdan çıkan kol elin altına kadar izleniyor. Açık el burnun altında. | Kumaş omuzla birleşiyor, kısa kollarda dirsek açık, uzun kollularda manşet avuçla birleşiyor. | Beş tende bilek ve avuç okunuyor. Uzun saç omuzda kısmi örtüşüyor. | At burnunu oynatırken omuz ve avuç biçimi korunuyor. |
| Unicorn | Omuz gövdeden yuvarlak iniyor. Burun açık avuçla buluşuyor. | Pelerin uzanan ön kola taşmıyor. Uzun kolda açık el, kumaş ucundan okunuyor. | Saç ve başörtüsü omuzun bir bölümünü örtebiliyor. Avucun tonu beş tende değişiyor. | Burun hareket ederken el açık ve omuz sabit. |
| T-Rex | Omuz ve önkol kesintisiz. Minik kol, açık elin önüne geliyor. | Kısa kol dirsekten önce bitiyor. Mont manşeti ve dinozor kolu yuvarlak silueti sürdürüyor. | Beş tende açık avuç izleniyor. Öndeki saç omuz kenarına kadar geliyor. | Çak yapan küçük kol hareket ediyor. Çocuğun açık eli ve omzu sabit. |
| Kuromi | Yuvarlak omuzdan çıkan açık elle Kuromi’nin uzattığı el örtüşüyor. | Omuz gövdede kalıyor. Açık avuç, kısa ve uzun kolda Kuromi’nin elinin altında kısmen görünüyor. | Avuç tonu beş tende değişiyor. Başörtüsünde omuzun üst çizgisi daha az görünüyor. | Kuromi’nin eli ve gövdesi hareket ediyor. Çocuğun bileği ve omzu yerini koruyor. |
| Kedi | Yuvarlak omuz, yumuşak dirsek ve açık el görülebiliyor. Parmaklar göğsün yanına değiyor. | Omuz gövdeye bağlı. Uzun kolluların bileğinde açık avuç okunuyor. | Açık avuç beş tende boyanıyor. Uzun saç omuz dikişinin bir bölümünü kapatıyor. | Kedi eli yakınında hafifçe salınıyor. Omuz ve açık avuç sabit. |
| Tavşan | Yuvarlak omuz ve açık el belli. Parmaklar burun ile göğsün üst kenarı arasına değiyor. | Kısa kol gövdeye bağlanıyor. Kapalı önkolda manşetle açık avuç arasındaki sınır seçiliyor. | El beş tende açık görünüyor. Uzun saç omuzda doğal örtüşüyor. | Tavşan başını oynatıyor. Temas örtüşmesi kareler arasında azalabiliyor. |

[Ölçüm dosyasındaki](kontrol/olcum.json) 232 hücrenin tamamında dinlenme anında el ile hayvanın alfa maskeleri örtüşüyor. 512 piksellik kartta sekiz hayvanın görünür yüksekliği ikinci turla aynı. Köpek 212, fil 228, at 194, unicorn 193, T-Rex 191, Kuromi 223, kedi 173 ve tavşan 169 piksel.

Paftalar gerçek üretim katmanlarından Vite SSR ve Pillow ile birleştirildi. TypeScript ve Vite üretim derlemesi geçti. İş ağacındaki bağımlılık bağlantısı TypeScript önbelleğini salt okunur bir dizine yönlendirdiği için `npm run build` geçici kopyada çalıştırıldı. Canlı tarayıcı davranışı kapsam dışıydı.

# Kol düzeltme 3. tur: yöntem değişiyor (Codex Sol)

Aynı worktree. `tur2_eski-yeni_hepsi.png` bak: 2. turda kol, omuzdan dışarı taşan kare bir kumaş blok + yukarı kıvrılan önkol oldu (pazı gösteren adam gibi, kontur yok, gövde siluetinden kopuk). 1. tur (`tur1_eski-yeni_hepsi.png`) ince sopa kol + minik hayvan. Kodla iki kemikli "tüp" kol çizme yöntemi İKİ TURDUR tutmadı; **bırakıyoruz**. Hayvan boyları 2. turdaki gibi (eskiye eşit/büyük) KALSIN, onlar iyi.

## Yeni yöntem: kucak pozlarındaki gibi çizilmiş poz + kıyafet türetme
Kucak (`cradle-*`) ve avuç (`palm-*`) pozları başarılı: ImageGen ile tek bir tişörtlü gövde+kol pozu çizildi, 14 kıyafet `gelistirme/avatar_uretim/v2_kiyafet/uyarla.py` ile ondan türetildi (`kaynak/*-cloth-mask`, `*-skin-mask`, `pose/v2/cradle-tshirt-body/front/detail`). Aynısını uzanma için yap:

1. **ImageGen ile 2 "uzanma" gövde pozu** (referans: `public/av/pose/v2/cradle-tshirt-body.webp` + onun front katmanı; aynı çocuk, aynı tişört, aynı çizgi: koyu sıcak kahve kontur, yumuşak mat boyama). Çocuğun üst gövdesi önden, izleyicinin sağındaki kolu yana-öne doğal uzanıyor: omuz yuvarlak ve gövde siluetinin parçası, üst kol omuzdan aşağı-dışa iner, dirsek yumuşak bükük, önkol ileri, açık rahat el (avuç hafif yukarı, parmaklar düz/hafif kıvrık, kanca/pençe değil). Diğer kol gövde yanında aşağı, kart altında kalır.
   - `reach-low`: el bel-göğüs altı hizasında (köpek patisi, kedi, tavşan).
   - `reach-mid`: el göğüs-omuz hizasında (fil hortumu, at/unicorn burnu, T-Rex çak, Kuromi el ele).
   Kol kalınlığı ve uzunluğu çocuğun gövdesine göre GERÇEK çocuk kolu: kısa kollu tişörtün kol ağzı omuzda normal genişlikte, ten kısmı ona göre. Kol vücuttan dışarı kare blok gibi taşmasın, omuz yuvarlak inişli.
2. Bu iki pozdan 14 kıyafeti `uyarla.py` yöntemiyle türet (kısa kollular kumaş dirsekten önce biter; uzun kollular bileğe kadar, manşetli; mont kapitone dokuyu, astronot/şövalye/dinozor/süper kahraman/doktor kendi detayını korusun; süper kahraman pelerini kolu bozmasın). Ten maskesi 5 tenle boyansın.
3. 8 temas sahnesi (köpek, fil, at, unicorn, T-Rex, Kuromi, kedi Yanımda, tavşan Yanımda) bu iki pozdan birini kullansın; hayvan eldeki temas noktasına yerleşir (hayvan boyunu küçültme; gerekirse hayvanı biraz kaydır). Çocuğun başı/kidBox diğer sahnelerle aynı. 1-2. turun prosedürel kol kodu/varlıkları kaldırılsın ya da devre dışı (kullanılmayan ölü kod bırakma).
4. Tepki kareleri yeni pozla.

## Kontrol
`kontrol/hepsi_eski-yeni.png` (8 tür, eski 7c5c64e | yeni, tişört), her tür `kontrol/<tür>_14-kiyafet.png`, `kontrol/<tür>_ten-sac.png`, ayrıca ImageGen ham çıktıları `kontrol/imagegen_ham/`. Kendin bak; "kol gövdenin doğal parçası mı, omuz yuvarlak mı, el doğal açık mı" sorularına her pafta için not düş (`akis_kol.md`). Kötüyse ImageGen'i yeniden çalıştır (en fazla 4 deneme/poz), istemleri `gelistirme/avatar_uretim/NOTLAR.md` → "Uzanma pozu (3 Ara)". tsc + build temiz. Tarayıcı açma, commit atma. Son mesaj ≤6 satır, dürüst.

# Elimde v2 · düzeltme 1 (Codex Sol)

Aynı worktree, ilk turun değişiklikleri duruyor (commitlenmedi, üstüne çalış). Orkestratör `kontrol/hepsi_eski-yeni.png`, `hayvan_13-tur.png`, `football_14-kiyafet.png` paftalarına baktı. Kollar ve 14 kıyafet iyi, onlara dokunma. Sorun eşyalarda:

1. **Eşyalar çok küçük.** Top çocuğun yumruğu kadar kalmış, kitap ve demet de küçük; uzaktan "elinde bir şey var" okunmuyor. Hedef (512 karta göre): top çapı göğüs genişliğinin ~%55-60'ı, gerçek çocuk futbol topu gibi; kitap açıkken iki elin dışına taşacak genişlikte; demet göğüs hizasına yükselen, belirgin çiçekler. Eller eşyanın iki yanından/altından tutsun, parmaklar önde kalsın. Bugünkü iki el pozunda eller birbirine fazla yakınsa, büyük eşyayı tutabilecek kadar ellerin ayrık olduğu bir poz ImageGen ile yeniden çiz (aynı referans ve stil, en fazla 4 deneme) ve 14 kıyafeti aynı yöntemle yeniden türet.
2. **Araba okunmuyor:** önden düz sarı-kırmızı bir disk gibi duruyor. Yandan ya da 3/4 görünüşte, dört tekerleği ve camı belli, kırmızı tahta oyuncak araba olsun; avuçlarda dursun, boyu topla benzer.
3. Uçurtma iyi, makara biraz büyüyebilir. Kitap çizimi iyi, yalnız büyüsün.
4. Hayvanlar: eşyaya doğru baksın. Yönü ters bakan tür varsa (sola değil sağa bakan), yatay çevirme yeterli; Kuromi ve yazı/simge içeren çizimleri çevirme.

Paftaları yeniden üret (aynı dosya adları), `akis_elimde.md`'ye "Düzeltme 1" bölümü ekle (eski/yeni boy ölçüleri). Kontrol ölçüsü: 160 px avatar boyunda eşyanın ne olduğu ilk bakışta anlaşılmalı; `kontrol/telefon_160px.png` diye 5 eşyayı 160 px'te yan yana koy ve kendin bak.

tsc + build temiz. Tarayıcı açma, commit atma, push yok. Son mesaj ≤5 satır, dürüst.

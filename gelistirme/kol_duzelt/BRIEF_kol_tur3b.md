# Kol 3. tur düzeltme: uzun kol kumaşı soluk (Codex Sol)

Aynı worktree, commitlenmemiş 3. tur değişiklikleri korunacak. Yöntem ve poz TUTTU; kısa kollular (tişört, çizgili, forma, tulum) iyi, onlara dokunma.

Sorun (`tur3_uzun_kol_sorun.png`, ayrıca `kontrol/<tür>_14-kiyafet.png`): uzun kollu kıyafetlerde (kapüşonlu, eşofman, yakalı kazak, ceket, astronot, doktor, dinozor, mont, şövalye, süper kahraman) uzanan kolun kumaşı gövdeden belirgin soluk/beyazımsı, yer yer yarı saydam beyaz çizgiler ve yamalı açık lekeler var; kumaş deseni (kapitone, fermuar kenarı şeritleri, örgü) kolda bulanık. Eşofmanda ve kapüşonluda sol (diğer) kol da gövdeden açık ve bloklu.

İstenen: her uzun kollu kıyafette her iki kolun rengi, tonu, gölgesi ve dokusu gövdeyle aynı ailede olsun (gövdenin kol omzu ile kolun devamı arasında ton farkı görünmesin); yarı saydam/beyaz çizgi kalmasın (alfa < 255 kumaş pikseli kol içinde olmasın); kontur koyu sıcak kahve ve kesintisiz. Gerekirse kumaşı gövdenin kendi kol bölgesinden örnekle, renk eşlemeyi gövdenin ortalama L*a*b değerine göre yap. Otomatik ölçüm: kol kumaş bölgesi ile gövde kumaşı ortalama renk farkı (ΔE) her kıyafette `kontrol/olcum.json`'a; hedef ΔE < 8.

Kontrol: 8 türün `*_14-kiyafet.png` paftalarını yeniden üret + `kontrol/uzun_kol_once-sonra.png` (köpek ve unicorn, uzun kollu 10 kıyafet, önce|sonra). Kendin bak. tsc + build temiz. Tarayıcı açma, commit atma. Son mesaj ≤5 satır.

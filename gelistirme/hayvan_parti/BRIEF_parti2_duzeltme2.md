# Parti 2 düzeltme 2: çocuk kartın solundan taşıyor (Codex Sol)

Aynı worktree, commitlenmemiş değişiklikler korunacak. Büyütme iyi oldu, ama gerçek tarayıcıda (375×812, ana sayfa avatar kartı ~230×200 px, yuvarlak köşeli bej kart) köpek ve fil sahnelerinde çocuk sola kaydırıldığı için:
- çocuğun saçı/başı kartın sol üst kenarından DIŞARI taşıyor (kart arka planının solunda, mavi gökyüzü üstünde görünüyor),
- gövdenin sol omzu kart kenarında dik bir çizgiyle kesik duruyor.
Senin `kart_kadraj_once-sonra.png` kadrajın sitedeki kartla aynı değil (orada taşma görünmüyor). Sitedeki gerçek kartın kırpımını/maskesini `Avatar.tsx` ve ana sayfa bileşeninde (avatar kartı, ayna, dükkân önizleme) bul ve kontrolü onunla yap.

İstenen: çocuk diğer sahnelerdeki (kucak, avuç, yanımda) yerinde ve boyunda kalsın, kartın içinde ortalı/aynı hizada. Hayvana yer gerekiyorsa çocuğu kaydırmak yerine hayvanı çocuğun önüne/yanına biraz bindir, ya da tüm sahneyi birlikte hafif küçült; hayvan yine bugünkü kadar okunur kalsın (köpek çocuğun başının ~yarısından büyük, fil omuz-göğüs boyunda), kart sağ kenarında kesilmesin (filin sağ kulağı/kuyruğu şu an kenara değiyor). Pati/hortum ele değmeye devam etsin.

Kontrol: gerçek kart kırpımıyla köpek, fil, papağan ve bir kucak (kapibara) sahnesi yan yana `kontrol2/kart_gercek_kadraj.png`; kendin bak. tsc + build temiz. Tarayıcı açma, commit atma. Son mesaj ≤6 satır.

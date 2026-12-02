# Parti 2 düzeltme: köpek ve fil çok küçük (Codex Sol)

Aynı worktree, commitlenmemiş parti 2 değişiklikleri korunacak. `akis_parti2.md` ve `kontrol2/` bak.

Orkestratör telefon boyunda (375×812, ana sayfa 240 px avatar kartı) baktı:
- **Köpek** çerçevenin sağ alt köşesine sıkışmış, kulağı/kuyruğu kart kenarında kesiliyor; çocuğun başının ~yarısı boyunda, "pati veriyor" zor okunuyor.
- **Fil** çocuğun başından küçük; yavru fil bile çocuğun omuz-göğüs hizasına kadar boylu olmalı.
- Papağan iyi, dokunma.

İstenen:
- Köpeği ~1.5×, fili ~1.8-2× büyüt. İkisi de kart çerçevesi (ana sayfa kartı, 160 px ayna, 80 px dükkân önizlemesi) içinde tam görünsün, kenarda kesilmesin. Gerekirse hayvanı biraz sola/aşağı al ya da bu sahnede çocuğu/başı biraz sola kaydır; uzanan kol ile pati/hortum teması korunmalı (kol katmanını sahneye göre yeniden konumla, el yine dokunsun).
- Büyütünce çizim bulanıklaşıyorsa kaynak PNG'den yeniden paketle, webp'yi büyük boyuttan üret.
- Kontrol: `kontrol2/` tabakalarını yeniden üret + 240 px kart kadrajında (ana sayfa avatar kartının kırpımı, `Avatar.tsx`'teki çerçeveye bak) eski/yeni yan yana `kontrol2/kart_kadraj_once-sonra.png`. Kendin bak.
- tsc + build temiz. Tarayıcı açma, commit atma. Son mesaj ≤6 satır.

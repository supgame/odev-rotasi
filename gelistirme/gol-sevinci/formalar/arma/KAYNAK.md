# Arma kaynakları

Armalar ilgili kulüplerin tescilli markasıdır. Dosyalar indirilen vektörlerin temizlenmiş halidir
(editör üst verisi ve gereksiz id'ler silindi, kalan id'ler `ID-` önekli); çizim değiştirilmedi.

| Dosya | Kaynak |
|---|---|
| gs.svg | Wikimedia Commons, `File:Galatasaray_4_Sterne_Logo.svg` |
| juve.svg | Wikimedia Commons, `File:Juventus_FC_-_logo_black_(Italy,_2020).svg` |
| barca.svg | en.wikipedia.org/wiki/File:FC_Barcelona_(crest).svg |
| arsenal.svg | en.wikipedia.org/wiki/File:Arsenal_FC.svg |
| rm.svg | en.wikipedia.org/wiki/File:Real_Madrid_CF.svg |
| psg.svg | en.wikipedia.org/wiki/File:Paris_Saint-Germain_F.C..svg |

Juventus'un beyaz halesi dosyada değil, `../uret.py` içindeki `arma()` ile eklenir.

## Yeniden üretim (proje kökünden)

    gelistirme/.venv/bin/python gelistirme/gol-sevinci/goal/uret_goal.py
    gelistirme/.venv/bin/python gelistirme/gol-sevinci/goal/uret_boyun.py   # yalnız forma/kol kalıbı değişirse

`/usr/bin/python3` (gi, Rsvg, Pango) ayrıca gerekir. `_ara/` ve `kontrol/` geçici çıktıdır.

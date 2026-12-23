"""Proje kökünden Python 3 ve Pillow ile çalıştırın. Çizimler ayrı ImageGen çıktılarıdır."""
import json
from pathlib import Path

from PIL import Image, ImageFilter

YERLESIM = {512: (225, 472, 285.5), 256: (234, 245, 128)}  # yükseklik, alt, merkez

def _sinir(im):
    return im.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()

def yerlestir(kaynak, kare):
    yukseklik, alt, merkez = YERLESIM[kare]
    im = kaynak.convert("RGBA")
    kutu = _sinir(im)
    if not kutu:
        raise ValueError("Alfa >= 128 piksel yok")

    l, t, r, b = kutu
    p = max(8, (b - t) // 20)
    im = im.crop((l - p, t - p, r + p, b + p)).convert("RGBa")
    n = max(1, round(im.height * yukseklik / (b - t)))

    for _ in range(20):
        w = max(1, round(im.width * n / im.height))
        yeni = im.resize((w, n), Image.Resampling.LANCZOS).convert("RGBA")
        kutu = _sinir(yeni)
        if not kutu:
            raise ValueError("Ölçekleme sonrası görünür piksel kalmadı")
        fark = yukseklik - (kutu[3] - kutu[1])
        if fark == 0:
            break
        n = max(1, n + fark)
    else:
        raise ValueError("Hedef yükseklik tutturulamadı")

    # Alfa >= 128 maskesinden 1 pikselden uzaktaki hareleri sil
    alfa = yeni.getchannel("A")
    maske = alfa.point(lambda a: 255 if a >= 128 else 0).filter(ImageFilter.MaxFilter(3))
    yeni.putalpha(Image.composite(alfa, Image.new("L", yeni.size), maske))

    l, t, r, b = _sinir(yeni)
    x = round(merkez - (l + r) / 2)
    y = alt - b  # alt: Pillow bbox'ının dışlayıcı alt sınırı

    al, at, ar, ab = yeni.getchannel("A").getbbox()
    if x + al < 0 or y + at < 0 or x + ar > kare or y + ab > kare:
        raise ValueError("Sprite kareye sığmıyor")

    tuval = Image.new("RGBA", (kare, kare))
    tuval.paste(yeni, (x, y))
    return tuval
av=Path('public/av')
def save(im,name):
    im.save(av/name,lossless=True,method=6)
def bounds(im):
    x,y,r,b=im.getbbox()
    return [x,y,r-x,b-y]
def update(path,key,values):
    p=av/path
    data=json.loads(p.read_text())
    obj=data
    for part in key.split('.'):obj=obj[part]
    obj.update(values)
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
src=Image.open(Path(__file__).with_name('normal.png'))
rest=yerlestir(src,512)
card=yerlestir(src,256)
print(_sinir(src),bounds(rest),_sinir(rest),bounds(card),_sinir(card))
save(card,'pet/lion.webp')
save(rest,'held/pet-lion-rest.webp')
save(rest,'pose/v2/cradle-lion-pet.webp')
x,y,w,h=bounds(rest)
update('held/pet-frames.json','lion',dict(bounds=[i/512 for i in (x,y,w,h)]))
def pos(x,y):
    return [round((x-256)*.89+263),round((y-256)*.89+279)]
update('pose/v2/manifest.json','companions.lion',dict(petRect=pos(x,y)+[round(w*.89),round(h*.89)]))
opened=yerlestir(Image.open(Path(__file__).with_name('kukreme.png')),512)
box=(232,299,265,328)
roar=rest.copy()
mask=Image.new('L',rest.size)
mask.paste(255,(235,302,262,325))
roar.paste(opened,mask=mask.filter(ImageFilter.GaussianBlur(1.0)))
roar.putalpha(rest.getchannel('A'))
save(roar,'held/pet-lion-roar.webp')
for im,name in [(rest,'detail'),(roar,'roar')]:
    part=Image.new('RGBA',rest.size)
    part.paste(im.crop(box),box)
    save(part,'pose/v2/cradle-lion-'+name+'.webp')
update('pose/v2/manifest.json','companions.lion.reaction',dict(pivot=pos(248.5,313.5)))

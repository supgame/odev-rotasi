"""Göz rengi maskesini yalnız irise sınırla (G7: alt kapak çizgisi ve göz beyazı boyanmasın).

Eski maske (faz8_yuz_ozellikleri.py) sıcak renk eşiğiyle elips içinde seçiyordu; alt kapak çizgisi ve beyazın kenarı da
sıcak kahve olduğu için boyanıyordu, irisin koyu üst kısmı ise boyanmıyordu (benekli). Yeni maske: göz çizimi ile
aynı gözün irissiz hâli (eshape_*_empty) arasındaki fark = iris. Parlama noktaları (çok açık) ve iris kenarındaki
1 px'lik çizgi dışarıda kalır. refs.json (boyama referansı) değişmez; renk tonu eskisiyle aynı kalır.

Çalıştır: gelistirme/.venv/bin/python3 gelistirme/avatar_uretim/bas/goz_maske.py
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

F = Path(__file__).resolve().parents[3] / 'public' / 'av' / 'features'


def rgba(p):
    return np.asarray(Image.open(p).convert('RGBA'), np.float32)


def mask_for(name):
    eye, empty = rgba(F / f'eshape_{name}.webp'), rgba(F / f'eshape_{name}_empty.webp')
    lum = eye[..., :3] @ [0.2126, 0.7152, 0.0722]
    diff = np.abs(eye[..., :3] - empty[..., :3]).max(-1)
    iris = (diff > 38) & (eye[..., 3] > 200)
    # Benek ve küçük adacıkları temizle, irisin içindeki boşlukları (parlama hariç) kapat.
    iris = ndimage.binary_opening(iris, iterations=1)
    lab, n = ndimage.label(iris)
    if n:
        sizes = ndimage.sum(iris, lab, range(1, n + 1))
        iris = np.isin(lab, 1 + np.where(sizes > 60)[0])
    iris = ndimage.binary_fill_holes(iris)
    # İnce çıkıntılar (beyazın iris yanındaki gölgesi) yuvarlak açmayla düşer.
    yy, xx = np.mgrid[-3:4, -3:4]
    iris = ndimage.binary_opening(iris, structure=xx ** 2 + yy ** 2 <= 9)
    # Kenardan 1 px içeri: iris çevresindeki koyu çizgi ve kapak çizgisi boyanmaz.
    iris = ndimage.binary_erosion(iris, iterations=1)
    m = iris.astype(np.float32)
    # Parlama noktaları beyaz kalsın (yumuşak geçiş).
    m *= np.clip((215 - lum) / 35, 0, 1)
    m = ndimage.gaussian_filter(m, 0.6) * iris
    return (np.clip(m, 0, 1) * 255).round().astype(np.uint8)


for name in ['round', 'almond', 'gentle', 'bright', 'upturn']:
    Image.fromarray(mask_for(name), 'L').convert('RGB').save(F / f'eshape_{name}_mask.webp', 'WEBP', lossless=True)
    print(name)

"""Fiyonklu saç bandı ve parti külahının saça oturuşunu gerçek alfadan hesaplar.

Yalnız bu iki şapkanın fit.place / fit.hairDy alanlarını yazar.
uret.py de ikinci şapka partisinden sonra apply() çağırır.

Çalıştır: gelistirme/.venv/bin/python3 gelistirme/avatar_uretim/bas/sapka_otur.py
Doğrula (yazmaz):                                                       ... sapka_otur.py --kontrol
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

AV = Path(__file__).resolve().parents[3] / 'public' / 'av'
N = 512
BAND = dict(scale=1.04, dx=16, dy=17)   # uçlar kafanın içine gelsin diye dar; dy saça göre ayrıca kayar
CONE = dict(scale=1.45, dx=-10, dy=127)


def alpha(path):
    return np.asarray(Image.open(AV / path).convert('RGBA'), dtype=np.float32)[..., 3] / 255


def moved(a, place):
    """render.ts yerleşimi: merkezden ölçek + kaydırma."""
    s = place.get('scale', 1)
    dx = (1 - s) * N / 2 + place.get('dx', 0)
    dy = (1 - s) * N / 2 + place.get('dy', 0)
    im = Image.fromarray((a * 255).astype(np.uint8), 'L').transform(
        (N, N), Image.Transform.AFFINE, (1 / s, 0, -dx / s, 0, 1 / s, -dy / s), resample=Image.Resampling.BILINEAR)
    return np.asarray(im) > 127


def band_parts():
    a = alpha('hat/bow_band.webp')
    yy, xx = np.mgrid[:N, :N]
    return {
        'sol': a * ((xx < 175) & (yy >= 136)),
        'sag': a * ((xx > 310) & (xx < 340) & (yy >= 136)),
        'fiyonk': a * ((xx >= 258) & (yy < 132)),
    }


def coverage(parts, hair, dy):
    out = {}
    for name, a in parts.items():
        m = moved(a, {**BAND, 'dy': BAND['dy'] + dy})
        out[name] = float(hair[m].mean())
    return out


def band_dy(parts, hair):
    """Uçlar ve fiyonk saça değsin; bant merkezi saç tepesinin ~16 px altında dursun."""
    top = int(np.flatnonzero(hair[:, 246:267].any(1))[0])
    center = 256 + (99 - 256) * BAND['scale'] + BAND['dy']
    want = min(max(top + 16 - center, -4), 12)

    def score(dy):
        c = coverage(parts, hair, dy)
        short = max(0, .97 - c['sol']) * 100 + max(0, .80 - c['sag']) * 30 + max(0, .35 - c['fiyonk']) * 30
        return short * 10 + abs(dy - want)

    return min(range(-12, 33), key=score)


def cone_dy(hair):
    a = alpha('hat/party.webp')
    x = int(np.median(np.where(a > .5)[1]))
    ys = np.where(a > .5)[0]
    tip, base = int(ys.min()), int(np.where(a[:, x] > .5)[0][-1])
    s, dy = CONE['scale'], CONE['dy']
    px = round(256 + (x - 256) * s + CONE['dx'])
    base_y, tip_y = 256 + (base - 256) * s + dy, 256 + (tip - 256) * s + dy
    cols = hair[:, px - 10:px + 11]
    cols = cols[:, cols.any(0)]
    contact = float(np.median(np.argmax(cols, axis=0)))
    d = contact + 10 - base_y
    # Tepe tuvalde en az 8 px içeride; taban alına inmesin.
    return int(round(min(max(d, 8 - tip_y), 130 - base_y)))


def fronts(man):
    out = {}
    for h in man['slots']['hair']['items']:
        out[h['id']] = alpha(h['layers']['front']) > .5
    return out


def apply(man):
    hair = fronts(man)
    band = band_parts()
    band_dys = {k: band_dy(band, v) for k, v in hair.items()}
    cone_dys = {k: cone_dy(v) for k, v in hair.items()}
    for it in man['slots']['hat']['items']:
        fit = it.get('fit')
        if it['layer'] == 'hat/bow_band.webp':
            fit['place'], fit['hairDy'] = dict(BAND), band_dys
        elif it['layer'] == 'hat/party.webp':
            fit['place'], fit['hairDy'] = dict(CONE), cone_dys
    return band, hair


def dump(man):
    text = json.dumps(man, ensure_ascii=False, indent=2)
    text = re.sub(r'"top": \[\s+([\d,\s]+?)\s+\]', lambda m: '"top": [' + re.sub(r'\s+', ' ', m.group(1)) + ']', text)
    text = re.sub(r'"place": \{\s+([^{}]+?)\s+\}', lambda m: '"place": { ' + re.sub(r'\s+', ' ', m.group(1)) + ' }', text)
    return text + '\n'


def main():
    path = AV / 'manifest.json'
    old = path.read_text()
    man = json.loads(old)
    band, hair = apply(man)
    fits = {it['layer']: it['fit'] for it in man['slots']['hat']['items'] if 'fit' in it}
    bad = []
    print(f"{'saç':<20}{'bant dy':>8}{'sol':>6}{'sağ':>6}{'fiyonk':>8}{'külah dy':>10}{'tepe y':>8}")
    tip = int(np.where(alpha('hat/party.webp') > .5)[0].min())
    for k, h in hair.items():
        d = fits['hat/bow_band.webp']['hairDy'][k]
        c = coverage(band, h, d)
        p = fits['hat/party.webp']['hairDy'][k]
        ty = 256 + (tip - 256) * CONE['scale'] + CONE['dy'] + p
        print(f"{k[5:]:<20}{d:>8}{c['sol']:>6.2f}{c['sag']:>6.2f}{c['fiyonk']:>8.2f}{p:>10}{ty:>8.1f}")
        if c['sol'] < .95 or c['fiyonk'] < .15 or ty < 6:
            bad.append(k)
    print('eşik altı:', bad or 'yok')
    if '--kontrol' in sys.argv:
        print('manifest güncel' if dump(man) == old else 'manifest FARKLI')
    else:
        path.write_text(dump(man))


if __name__ == '__main__':
    main()

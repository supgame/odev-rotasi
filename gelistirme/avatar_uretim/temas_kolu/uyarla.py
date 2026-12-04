"""Ayaktaki sağ kolun kumaşını temas omzundan bileğe taşır (Pillow)."""
import json
import math
from pathlib import Path

from PIL import Image

AV = Path(__file__).resolve().parents[3] / 'public' / 'av'
OUT = AV / 'pose' / 'contact'

# Kaynak kolun iç kenarı (omuz, kol sonu) ve pozda kalan gövdenin yan dikişi.
# Kısa kollularda kaynak manşetin iç ve dış uçları ayrı ayrı örneklenir.
GARMENTS = {
    'tshirt': (343, 350, 478, 451, 354),
    'hoodie': (346, 359, 507, 507, 361),
    'tracksuit': (348, 353, 507, 507, 357),
    'collared_sweater': (350, 351, 508, 508, 357),
    'blazer': (350, 348, 508, 508, 352),
    'overalls': (360, 369, 476, 465, 360),
    'striped_tee': (346, 359, 481, 470, 360),
    'football': (351, 354, 481, 467, 353),
    'astronaut': (345, 350, 507, 507, 353),
    'knight': (340, 340, 509, 509, 345),
    'superhero': (343, 347, 508, 508, 351),
    'doctor': (347, 350, 507, 507, 354),
    'dinosaur': (346, 349, 507, 507, 353),
    'winter_coat': (351, 350, 508, 508, 355),
    'knit_sweater': (350, 351, 508, 508, 357),
    'denim_jacket': (350, 348, 508, 508, 352),
    'plaid_shirt': (346, 359, 481, 470, 360),
    'pajama': (346, 359, 507, 507, 361),
    'raincoat': (346, 349, 507, 507, 353),
    'dress': (346, 359, 481, 470, 360),
    'vest': (347, 350, 507, 507, 354),
    'firefighter': (351, 350, 508, 508, 355),
    'chef': (347, 350, 507, 507, 354),
    'pirate': (350, 348, 508, 508, 352),
    'princess': (346, 359, 481, 470, 360),
}
SHORT = {'tshirt', 'overalls', 'striped_tee', 'football', 'plaid_shirt', 'dress', 'princess'}
# El kaynağında manşetin geçtiği enine kesit. Pet ve el aynı dönüşümü kullanır.
WRISTS = {
    'cat': (((108, 298), (139, 351)), ((61, 308), (85, 373))),
    'dog': (((99, 353), (115, 412)), ((55, 368), (75, 422))),
    'rabbit': (((78, 340), (103, 431)), ((45, 360), (69, 432))),
}
X_SHIFT = .025
KID_BOX = {'x': -.225, 'y': .035, 'size': 1.16}
N = 512


def mix(a, b, amount):
    return a + (b - a) * amount


def unit(value):
    return min(1, max(0, value))


def kid_point(point, placement):
    x, y = point
    return ((placement['x'] + X_SHIFT + x * placement['size'] / N - KID_BOX['x']) * N / KID_BOX['size'],
            (placement['y'] + y * placement['size'] / N - KID_BOX['y']) * N / KID_BOX['size'])


def trim_hand(src, wrist):
    """Bileğin kumaş altında kalacak kısmını kaldır, birleşimde 2 px bindir."""
    (tx, ty), (bx, by) = wrist
    cut = Image.new('L', src.size)
    data = cut.load()
    alpha = src.getchannel('A').load()
    x0, y0, x1, y1 = src.getchannel('A').getbbox()
    for y in range(y0, y1):
        edge = mix(tx, bx, (y - ty) / (by - ty))
        for x in range(x0, x1):
            data[x, y] = round(alpha[x, y] * unit(x - edge + 4))
    src.putalpha(cut)
    return src


def bilinear(im, x, y):
    x, y = min(N - 1.001, max(0, x)), min(N - 1.001, max(0, y))
    i, j = int(x), int(y)
    a, b = x - i, y - j
    return tuple(mix(mix(p, q, a), mix(r, s, a), b)
                 for p, q, r, s in zip(im[i, j], im[i + 1, j], im[i, j + 1], im[i + 1, j + 1]))


def is_cape(red, green, blue):
    return red > green * 1.45 and red > blue * 1.15


def sleeve_art(src, dye, key, wrist, skin=None):
    inner_start, inner_end, end_i, end_o, seam = GARMENTS[key]
    short = key in SHORT
    # Yüksek uç omuz başında, alçak uç koltuk altında. Bilekte çizimin
    # enine kesitini kullanmak el ile manşeti aynı çizgiye getirir.
    root_top, root_bottom = (seam, 358), (seam - 14, 418)
    tip_top, tip_bottom = wrist
    # El ile kumaşın kenar yumuşatması arasında boşluk kalmasın.
    end_top = (tip_top[0] + 1, tip_top[1] - .8)
    end_bottom = (tip_bottom[0] + 1, tip_bottom[1] + .8)

    def section(t):
        t = unit(t)
        curve = math.sin(t * math.pi) * (7 if short else 4)
        return (mix(root_top[0], end_top[0], t), mix(root_top[1], end_top[1], t) - curve,
                mix(root_bottom[0], end_bottom[0], t), mix(root_bottom[1], end_bottom[1], t) + curve)

    def across(t, x, y):
        a, b, c, d = section(t)
        return (x - a) * (d - b) - (y - b) * (c - a)

    pixels = src.load()
    outer_start, inner_y = (420, 425) if key == 'superhero' else (373, 390)
    outside = []
    for y in range(outer_start, max(end_o, end_i) + 2):
        edge = next(x for x in range(N - 1, 256, -1) if pixels[x, y][3] >= 140
                    and (key != 'superhero' or not is_cape(*pixels[x, y][:3])))
        outside.append(edge - 1)

    result = Image.new('RGBA', src.size)
    mask = Image.new('L', src.size)
    sleeve_skin = Image.new('L', src.size) if skin else None
    px, mp = result.load(), mask.load()
    # Örnekleme premultiplied; şeffaf kaynak kenarı siyah saçak bırakmaz.
    cloth = src.convert('RGBa').load()
    md = dye.convert('RGB').load() if dye else None
    ms = skin.convert('RGB').load() if skin else None
    x_values, y_values = zip(root_top, root_bottom, end_top, end_bottom)
    for y in range(int(min(y_values)) - 12, int(max(y_values)) + 13):
        for x in range(int(min(x_values)) - 7, int(max(x_values)) + 7):
            sx, sy = x + .5, y + .5
            if across(0, sx, sy) < -60 or across(1, sx, sy) > 12:
                continue
            lo, hi = 0., 1.
            for _ in range(12):
                mid = (lo + hi) / 2
                if across(mid, sx, sy) > 0:
                    lo = mid
                else:
                    hi = mid
            t = (lo + hi) / 2
            a, b, c, d = section(t)
            width = math.hypot(c - a, d - b)
            u = ((sx - a) * (c - a) + (sy - b) * (d - b)) / width**2
            edge = min(u, 1 - u) * width
            alpha = unit(edge + .45) * unit(.65 - across(1, sx, sy) / width)
            if alpha == 0:
                continue
            oy = mix(outer_start, end_o, t)
            iy = mix(inner_y, end_i, t)
            row = int(oy) - outer_start
            ox = mix(outside[row], outside[row + 1], oy % 1)
            ix = mix(inner_start, inner_end, t)
            fx, fy = mix(ox, ix, unit(u)), mix(oy, iy, unit(u))
            red, green, blue, opacity = bilinear(cloth, fx, fy)
            if opacity < 5:
                continue
            # İnce kontur ve uzun kollarda bileğe yakın manşet dikişi.
            shade = .76 + .24 * unit(edge / 3)
            if not short:
                shade *= 1 - .19 * math.exp(-((t - .87) / .024)**2)
                shade *= 1 - .13 * unit((t - .88) / .12)
            factor = 255 * shade / opacity
            px[x, y] = (*(min(255, round(ch * factor)) for ch in (red, green, blue)),
                        round(alpha * opacity))
            if md:
                mp[x, y] = round(bilinear(md, fx, fy)[0])
            if ms:
                sleeve_skin.putpixel((x, y), round(bilinear(ms, fx, fy)[0]))
    return result, mask, sleeve_skin


def standing_torso(src, key):
    """Kaynak pozun aşağı sarkan sağ kolunu koltuk altındaki dikişte ayır."""
    seam = GARMENTS[key][-1]
    pixels = src.load()
    for y in range(360, N):
        # Omuzdaki orijinal kumaştan, koltuk altındaki gövde dikişine geç.
        edge = mix(379, seam, unit((y - 366) / 44))
        for x in range(int(edge) - 3, N):
            r, g, b, a = pixels[x, y]
            if not a:
                continue
            if key == 'superhero' and is_cape(r, g, b):
                continue  # Kırmızı pelerin, kol temizlenirken yerinde kalır.
            cover = unit(edge - x + .5)
            shade = .76 + .24 * unit((edge - x) / 2)
            pixels[x, y] = (round(r * shade), round(g * shade), round(b * shade), round(a * cover))
    return src


def save(im, name):
    im.save(OUT / name, lossless=True, method=6)
    return f'pose/contact/{name}'


def main(selected=None):
    """Package contact sleeves. With selected, only those new garment stems are written."""
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((AV / 'manifest.json').read_text())
    placement = json.loads((AV / 'pose/hero/placement.json').read_text())
    clothes = manifest['slots']['clothes']['items']
    available = {Path(item['layer']).stem for item in clothes}
    full = selected is None
    selected = available if full else set(selected)
    missing = selected - available
    if missing:
        raise ValueError(f'Kıyafet manifestinde bulunamadı: {sorted(missing)}')
    if not selected <= GARMENTS.keys():
        raise ValueError(f'Kol ayarı eksik: {sorted(selected - GARMENTS.keys())}')
    manifest_path = OUT / 'manifest.json'
    existing = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    results = {} if full else existing.get('garments', {})
    for item in clothes:
        path = item['layer']
        key = Path(path).stem
        if key not in selected:
            continue
        source = Image.open(AV / path).convert('RGBA')
        dye = Image.open(AV / item['mask']).convert('L') if item.get('mask') else None
        skin = Image.open(AV / item['skinMask']).convert('L') if item.get('skinMask') else None
        torso = standing_torso(source.copy(), key)
        torso_path = save(torso, f'{key}-torso.webp')
        results[path] = {'torso': torso_path, 'animals': {}}
        for pet, (long_wrist, short_wrist) in WRISTS.items():
            pos = placement[f'{pet}-side']
            wrist = short_wrist if key in SHORT else long_wrist
            arm, mask, sleeve_skin = sleeve_art(source, dye, key, [kid_point(p, pos) for p in wrist], skin)
            stem = f'{pet}-{key}'
            parts = {'sleeve': save(arm, f'{stem}-sleeve.webp')}
            if dye:
                parts['mask'] = save(mask, f'{stem}-mask.webp')
            if sleeve_skin and sleeve_skin.getbbox():
                parts['skinMask'] = save(sleeve_skin, f'{stem}-skin-mask.webp')
                parts['skinRef'] = item['skinRef']
            results[path]['animals'][pos['pet']] = parts
    if full or not existing:
        hands = {}
        for pet, wrists in WRISTS.items():
            pos = placement[f'{pet}-side']
            hands[pos['pet']] = {}
            for kind, wrist in zip(('long', 'short'), wrists):
                hand = Image.open(AV / pos['hand']).convert('RGBA')
                hands[pos['pet']][kind] = save(trim_hand(hand, wrist), f'{pet}-{kind}-hand.webp')
        existing = {'xShift': X_SHIFT, 'kidBox': KID_BOX, 'hands': hands, 'garments': {}}
    paths = existing.get('short', []) + [
        item['layer'] for item in clothes if Path(item['layer']).stem in SHORT
    ]
    existing['short'] = list(dict.fromkeys(paths))
    existing['garments'] = results
    manifest_path.write_text(json.dumps(existing, indent=2) + '\n')


if __name__ == '__main__':
    main()

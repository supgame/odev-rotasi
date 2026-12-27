#!/usr/bin/env python3
"""Birbirinden bağımsız ImageGen düzenlemelerini kaynak pozlara yerleştir."""
from collections import deque
from pathlib import Path
import json
import shutil
import subprocess

from PIL import Image, ImageChops, ImageDraw, ImageFilter

RECORD = Path(__file__).resolve().parent
ROOT = RECORD.parents[4]
SCRATCH = ROOT / '.check/yaka-v2'
CANDIDATE = SCRATCH / 'candidate'
SIZE = 512, 512
WIDTH = 208
HEIGHT = 144
TOP = 260
FRAMES = {
    'cradle': (135, [(38, 33), (63, 25), (78, 27), (128, 27), (146, 25),
                     (166, 39), (166, 62), (149, 82), (125, 95), (76, 95), (48, 79), (37, 61)]),
    'palm': (97, [(43, 30), (65, 21), (80, 22), (123, 22), (144, 21),
                  (161, 34), (165, 56), (149, 74), (125, 87), (77, 87), (54, 76), (43, 58)]),
}

JUNCTIONS = {
    'cradle': [
        [(52, 31), (60, 16), (71, 12), (78, 23), (79, 43), (75, 55), (61, 61), (48, 53)],
        [(124, 23), (130, 12), (145, 13), (154, 29), (159, 47), (157, 57), (142, 61), (132, 50)],
    ],
    'palm': [
        [(49, 30), (60, 15), (70, 10), (78, 17), (80, 37), (74, 54), (58, 56), (48, 46)],
        [(125, 22), (132, 9), (148, 12), (154, 26), (160, 40), (158, 54), (141, 57), (129, 48)],
    ],
}


def ramp(value, low, high):
    return min(1, max(0, (value - low) / (high - low)))


def blend(before, after, weight):
    return round((1 - weight) * before + weight * after)


def luma(rgb):
    r, g, b = rgb[:3]
    return .2126 * r + .7152 * g + .0722 * b


def read(path, mode):
    with Image.open(path) as im:
        assert im.size == SIZE, path
        return im.convert(mode)


def save_exact(im, path):
    # WebP'de tüm RGBA baytları, görünmez RGB dâhil, doğrulanır.
    subprocess.run(
        ['magick', '-size', '512x512', '-depth', '8', f'{im.mode.lower()}:-',
         '-define', 'webp:lossless=true', '-define', 'webp:exact=true', str(path)],
        input=im.tobytes(), check=True,
    )
    assert im.tobytes() == read(path, im.mode).tobytes(), path


def connected_neck(art):
    """Ayırıcı koyu yaka dikişinin üstündeki açık nötr ten bölgesi."""
    seed = (101, 14)
    points = {seed}
    stack = deque([seed])
    while stack:
        x, y = stack.popleft()
        for point in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            xx, yy = point
            if point in points or not (48 < xx < 156 and 0 < yy < 74):
                continue
            pixel = art.getpixel(point)
            if luma(pixel) > 95 and max(pixel) - min(pixel) < 13:
                points.add(point)
                stack.append(point)
    matte = Image.new('L', (WIDTH, HEIGHT))
    for point in points:
        matte.putpixel(point, 255)
    return matte.filter(ImageFilter.MaxFilter(3))


def dilate_disk(mask, radius):
    expanded = mask.copy()
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx * dx + dy * dy <= radius * radius:
                expanded = ImageChops.lighter(expanded, ImageChops.offset(mask, dx, dy))
    return expanded


def transparent_art(pixel, backdrop):
    """Siluet ImageGen'deki kum rengi fonu ayırarak elde edilir."""
    r, _, b = pixel
    reference, _, reference_blue = backdrop
    chroma = ramp((reference - reference_blue) - (r - b), 4, 23)
    shadow = ramp(reference - r, 5, 137)
    coverage = max(chroma, shadow)
    if not coverage:
        return pixel, 0
    unmatte = tuple(round(max(0, min(255, (v - (1 - coverage) * bg) / coverage)))
                    for v, bg in zip(pixel, backdrop))
    return unmatte, coverage


def over_mix(before, after, old_alpha, new_alpha, weight):
    final_alpha = (1 - weight) * old_alpha + weight * new_alpha
    if not final_alpha:
        return (*before[:3], 0)
    rgb = tuple(round(((1 - weight) * a * old_alpha + weight * b * new_alpha) / final_alpha)
                for a, b in zip(before, after))
    return (*rgb, round(255 * final_alpha))


def shoulder_white(rgb, old_skin, pose, x):
    left, right = (36, 169) if pose == 'cradle' else (41, 163)
    return (x <= left or x >= right) and old_skin < 16 and min(rgb[:3]) > 125


def make(pose, left, polygon):
    prefix = f'{pose}-football-'
    old = RECORD / 'eski'
    original = read(old / f'{prefix}body.webp', 'RGBA')
    original_cloth = read(old / f'{prefix}cloth-mask.webp', 'RGB')
    original_skin = read(old / f'{prefix}skin-mask.webp', 'RGB')
    front = read(old / f'{prefix}front.webp', 'RGBA')
    body, cloth, skin = (layer.copy() for layer in (original, original_cloth, original_skin))
    opaque = original.getchannel('A').point(lambda v: 255 if v >= 252 else 0)
    ImageDraw.floodfill(opaque, (0, 0), 128)
    interior = opaque.point(lambda v: 0 if v == 128 else 255)
    edge = interior.filter(ImageFilter.MinFilter(3))
    with Image.open(RECORD / 'girdi' / f'{pose}-imagegen.png') as raw:
        # Tek geometrik işlem eş oranlı küçültme. Yakaların çizgisi PNG'lerden gelir.
        height = round(raw.height * WIDTH / raw.width)
        assert height == HEIGHT, (pose, raw.size)
        art = raw.convert('RGB').resize((WIDTH, height), Image.Resampling.LANCZOS)

    neck = connected_neck(art)
    backdrop = art.getpixel((8, 21))
    local = Image.new('L', (WIDTH, HEIGHT))
    ImageDraw.Draw(local).polygon(polygon, fill=255)
    local = local.filter(ImageFilter.GaussianBlur(4))
    junction = Image.new('L', (WIDTH, HEIGHT))
    junction_draw = ImageDraw.Draw(junction)
    for points in JUNCTIONS[pose]:
        junction_draw.polygon(points, fill=255)
    junction = junction.filter(ImageFilter.GaussianBlur(2))
    matte = Image.new('L', SIZE)
    silhouette_matte = Image.new('L', SIZE)
    # İnce alfa değişimlerinde izin alanı mevcut dış kenardan altı
    # pikseli geçemez. Pozun ImageGen görüntüsü bu alanın şeklini verir.
    edge_strip_outer = dilate_disk(opaque.point(lambda v: 255 if v == 255 else 0), 6)
    edge_strip_inner = ImageChops.invert(dilate_disk(ImageChops.invert(interior), 6))
    for y in range(HEIGHT):
        for x in range(WIDTH):
            at = left + x, TOP + y
            opacity = local.getpixel((x, y))
            tip = junction.getpixel((x, y))
            exterior = edge.getpixel(at) < 252
            on_edge_band = edge_strip_outer.getpixel(at) and not edge_strip_inner.getpixel(at)
            may_move_silhouette = tip >= 8 and on_edge_band
            if (opacity < 5 and not may_move_silhouette) or front.getpixel(at)[3]:
                continue
            if exterior and not may_move_silhouette:
                continue
            old_body = original.getpixel(at)
            old_skin = original_skin.getpixel(at)[0]
            candidate = art.getpixel((x, y))
            r, _, b = candidate
            value = luma(candidate)
            if shoulder_white(old_body, old_skin, pose, x):
                continue

            old_alpha = old_body[3] / 255
            replace_alpha = 1
            weight = min(1, opacity / 238)
            if may_move_silhouette:
                weight = min(1, max(opacity if not exterior else 0, tip) / 238)
                candidate, source_alpha = transparent_art(candidate, backdrop)
                # Alfa değişikliği yalnız uçların kendi maskesiyle yumuşar.
                alpha_weight = ramp(tip, 12, 200)
                replace_alpha = (1 - alpha_weight) * old_alpha + alpha_weight * source_alpha
                silhouette_matte.putpixel(at, tip)
            elif value > 110 and r - b > 13:
                continue

            # Boyun alanı yalnız koyu dikişin üstündeki bağlantılı gri bölge.
            # Bu sınırda giydirme boyası gri boşluk üretmemesi için tene geçer.
            value = luma(candidate)
            neck_boundary = bool(neck.getpixel((x, y)))
            exposed = ramp(value, 41, 86) if neck_boundary else 0
            join = x < 63 or x > 142
            stripe = ramp(value, 125, 205) if join and not exposed else 0
            if not may_move_silhouette and not exposed and not join and min(candidate) > 125:
                continue
            if exposed == 1 and old_skin == 255 and old_body[3] >= 252 and not may_move_silhouette:
                continue

            old_cloth = original_cloth.getpixel(at)[0]
            new_cloth = 0 if neck_boundary else round(255 * (1 - stripe) * ramp(value, 18, 46))
            new_skin = round(255 * exposed)
            after = over_mix(old_body[:3], candidate, old_alpha, replace_alpha, weight)
            body.putpixel(at, after)
            cloth.putpixel(at, (blend(old_cloth, new_cloth, weight),) * 3)
            skin.putpixel(at, (blend(old_skin, new_skin, weight),) * 3)
            matte.putpixel(at, round(weight * 255))

    for layer, result in [('body', body), ('cloth-mask', cloth), ('skin-mask', skin)]:
        save_exact(result, CANDIDATE / f'{prefix}{layer}.webp')
    shutil.copyfile(old / f'{prefix}front.webp', CANDIDATE / f'{prefix}front.webp')
    matte.save(RECORD / 'girdi' / f'{pose}-birlesim.png')
    silhouette_matte.save(RECORD / 'girdi' / f'{pose}-uclardaki-alfa.png')

    assert (old / f'{prefix}front.webp').read_bytes() == (CANDIDATE / f'{prefix}front.webp').read_bytes()
    counts = {'body': 0, 'cloth-mask': 0, 'skin-mask': 0}
    changed = []
    alpha_pockets = 0
    alpha_junction = 0
    for i, (a, b, c, d, e, f, mix, alpha, hand) in enumerate(zip(
        original.get_flattened_data(), body.get_flattened_data(), original_cloth.get_flattened_data(), cloth.get_flattened_data(),
        original_skin.get_flattened_data(), skin.get_flattened_data(), matte.get_flattened_data(), edge.get_flattened_data(), front.get_flattened_data(),
    )):
        assert d[0] == d[1] == d[2] and f[0] == f[1] == f[2]
        if (a, c, e) == (b, d, f):
            continue
        at = i % 512, i // 512
        changed.append(at)
        tip = silhouette_matte.getpixel(at)
        assert mix and (alpha >= 252 or tip) and not hand[3], at
        if a[3] != b[3]:
            if tip:
                assert edge_strip_outer.getpixel(at) and not edge_strip_inner.getpixel(at), at
                alpha_junction += 1
            else:
                assert a[3] < b[3] and interior.getpixel(at), at
                alpha_pockets += 1
        assert not shoulder_white(a, e[0], pose, at[0] - left), at
        assert left + 25 <= at[0] < left + 185 and 265 <= at[1] < 363, at
        for name, differs in [('body', a != b), ('cloth-mask', c != d), ('skin-mask', e != f)]:
            counts[name] += differs
    assert all(counts.values())
    assert changed
    xs, ys = zip(*changed)
    return {'changed': counts, 'bounds': [min(xs), min(ys), max(xs), max(ys)],
            'interior_alpha': alpha_pockets, 'junction_alpha': alpha_junction, 'edge_outside_junctions': 0, 'outside_matte': 0, 'white_stripes': 0, 'front': 0}


if __name__ == '__main__':
    CANDIDATE.mkdir(parents=True, exist_ok=True)
    results = {pose: make(pose, *frame) for pose, frame in FRAMES.items()}
    data = json.dumps(results, indent=2) + '\n'
    (RECORD / 'piksel-kontrolu.json').write_text(data)
    print(data, end='')

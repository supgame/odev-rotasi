"""Kanonik PNG'leri kart, kucak, tepki ve mevcut temas tuvaline yerleştirir."""
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

from v2_hayvan import ROOT, SOURCE, OUTPUT

AV = ROOT / 'public/av'
MANIFEST = OUTPUT / 'manifest.json'
# Kucak katmanlarının 512 px tuvalinde ölçülen gerçek yerleşimler.
CRADLE = {
    'cat': (204, 247, 148, 221),
    'panda': (194, 246, 178, 228),
    'capybara': (183, 246, 192, 228),
}
# Mevcut temas (Akış T) el ve manşet koordinatlarına göre yerleştirme.
SIDE = {
    'cat': (159, 115, 242, 397),
    'rabbit': (151, 123, 325, 389),
}
# Ayırma noktaları gözle okunmuş 575 px yüksekliğindeki ana PNG'ler üzerinden.
CAT_HEAD = [(0, 0), (525, 0), (525, 272), (263, 275), (219, 278), (183, 267), (167, 263), (0, 262)]
PANDA_EAR = [(314, 168), (325, 120), (411, 110), (417, 219), (345, 221), (338, 202), (328, 184)]
ORANGE = [(211, 29), (304, 30), (302, 59), (274, 72), (285, 84), (291, 102),
          (288, 114), (276, 125), (264, 131), (239, 129), (222, 119), (215, 104), (218, 85), (243, 67)]


def load(animal):
    art = Image.open(SOURCE / f'{animal}.png').convert('RGBA')
    # Gerçek siluetin dışındaki yarı saydam üretim serpintisini temizle.
    pixels = np.array(art)
    alpha = pixels[:, :, 3]
    labels, count = ndimage.label(alpha > 110)
    areas = np.bincount(labels.ravel(), minlength=count + 1)
    areas[0] = 0
    keep = ndimage.binary_dilation(labels == areas.argmax(), iterations=4)
    alpha[~keep] = 0
    return Image.fromarray(pixels)


def isolate(art, points):
    factor = art.height / 575
    matte = Image.new('L', art.size)
    ImageDraw.Draw(matte).polygon([(round(x * factor), round(y * factor)) for x, y in points], fill=255)
    layer = Image.new('RGBA', art.size)
    layer.paste(art, mask=matte)
    return layer, matte


def underlap(art, matte, bridge=None):
    fixed = art.copy()
    fixed.paste((0, 0, 0, 0), mask=matte)
    if bridge:
        factor = art.height / 575
        support = Image.new('RGBA', art.size)
        bounds, color = bridge
        ImageDraw.Draw(support).ellipse(tuple(round(x * factor) for x in bounds), fill=color)
        support.alpha_composite(fixed)
        return support
    return fixed


def details(animal, art):
    if animal == 'cat':
        detail, matte = isolate(art, CAT_HEAD)
        fixed = underlap(art, matte, ((171, 259, 264, 314), '#d98a3c'))
        return fixed, detail, (224, 275), None, None, 'rub', 'Kediyi sev', 'Mırr'
    if animal == 'panda':
        detail, matte = isolate(art, PANDA_EAR)
        fixed = underlap(art, matte, ((335, 179, 378, 218), '#675347'))
        return fixed, detail, (346, 207), None, None, 'ear', 'Pandanın kulağına dokun', 'Hı-hı!'
    orange, matte = isolate(art, ORANGE)
    fixed = underlap(art, matte, ((229, 118, 272, 147), '#bd773c'))
    # Açık göz ince bir kapak çizgisinin üstüne oturur. Tepkide yalnız bu
    # küçük katman saydamlaşır; baş ve pençeler yer değiştirmez.
    eye, eye_mask = isolate(art, [(220, 185), (246, 183), (274, 186), (276, 196), (266, 204), (234, 205), (220, 200)])
    factor = art.height / 575
    eye_patch = fixed.crop(tuple(round(x * factor) for x in (217, 204, 279, 223)))
    closed = Image.new('RGBA', art.size)
    closed.paste(eye_patch.resize((round(64 * factor), round(25 * factor))), (round(216 * factor), round(182 * factor)))
    ImageDraw.Draw(closed).line(
        [(round(x * factor), round(y * factor)) for x, y in [(224, 193), (231, 196), (242, 198), (253, 198), (264, 195), (270, 191)]],
        fill='#613d27', width=round(1.7 * factor), joint='curve',
    )
    fixed.paste(closed, mask=eye_mask)
    return fixed, eye, (246, 193), orange, (250, 127), 'blink', 'Kapibaraya dokun', '…mutlu'


def squint(detail):
    # Aynı boyalı gözleri kıs: çevredeki cilt yumuşak geçişle yerinde kalır.
    result = detail.copy()
    factor = detail.height / 575
    for x0, y0, x1, y1, upper, lower in [(140, 151, 183, 199, 159, 192), (199, 169, 273, 214, 178, 206)]:
        left, top, right, bottom = (round(p * factor) for p in (x0, y0, x1, y1))
        start, end = (round(p * factor) - top for p in (upper, lower))
        patch = detail.crop((left, top, right, bottom))
        inset = round((end - start) * .22)
        warped = Image.new('RGBA', patch.size)
        for first, last, y, height in [
            (0, start, 0, start + inset),
            (start, end, start + inset, end - start - 2 * inset),
            (end, patch.height, end - inset, patch.height - end + inset),
        ]:
            warped.paste(patch.crop((0, first, patch.width, last)).resize((patch.width, height), Image.Resampling.LANCZOS), (0, y))
        blend = Image.new('L', patch.size)
        edge = round(3 * factor)
        ImageDraw.Draw(blend).rectangle((edge, edge, patch.width - edge, patch.height - edge), fill=255)
        result.paste(warped, (left, top), blend.filter(ImageFilter.GaussianBlur(edge)))
    return result


def fitted_box(art, rect):
    x, y, w, h = rect
    ratio = min(w / art.width, h / art.height)
    width, height = round(art.width * ratio), round(art.height * ratio)
    return (x + (w - width) // 2, y + h - height, width, height)


def render(layer, crop, rect, size=512):
    x, y, w, h = rect
    imposed = Image.new('RGBA', (size, size))
    imposed.alpha_composite(layer.crop(crop).resize((w, h), Image.Resampling.LANCZOS), (x, y))
    return imposed


def write(image, path):
    image.save(path, lossless=True, method=4)


def build():
    manifest = json.loads(MANIFEST.read_text())
    companions = {}
    for animal in ('chick', 'rabbit', *CRADLE):
        art = load(animal)
        crop = art.getbbox()
        trimmed = art.crop(crop)
        # Kare kartta en uzun kenar 80 px önizlemede yaklaşık 70 px yer kaplar.
        card = fitted_box(trimmed, (10, 10, 236, 236))
        card = (card[0], (256 - card[3]) // 2, *card[2:])
        write(render(art, crop, card, 256), AV / 'pet' / f'{animal}.webp')
        if animal in SIDE:
            write(render(art, crop, SIDE[animal]), AV / 'pose/hero' / f'{animal}-side-pet.webp')
        if animal not in CRADLE:
            continue
        rect = CRADLE[animal]
        fixed, detail, pivot, accessory, accessory_pivot, motion, label, reply = details(animal, art)

        def place_pivot(point):
            factor = art.height / 575
            return [round(pos + (p * factor - low) * length / extent, 3)
                    for pos, p, low, length, extent in zip(rect[:2], point, crop[:2], rect[2:], trimmed.size)]

        entry = dict(petRect=list(rect), reaction=dict(type=motion, pivot=place_pivot(pivot), label=label, reply=reply))
        for key, layer in [('pet', fixed), ('detail', detail), ('accessory', accessory)]:
            if layer is None:
                continue
            name = f'cradle-{animal}-{key}.webp'
            entry[key] = f'pose/v2/{name}'
            write(render(layer, crop, rect), OUTPUT / name)
        if animal == 'cat':
            name = 'cradle-cat-squint.webp'
            entry['reactionDetail'] = f'pose/v2/{name}'
            write(render(squint(detail), crop, rect), OUTPUT / name)
        if accessory_pivot:
            entry['reaction']['accessoryPivot'] = place_pivot(accessory_pivot)
        companions[animal] = entry
    legacy = load('cat-cradle-legacy').resize((640, 640), Image.Resampling.LANCZOS)
    write(legacy, AV / 'pose/cat-cradle.webp')
    manifest['companions'] = companions
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    build()

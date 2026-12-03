"""Kanonik PNG'lerden parti 2 kartlarını, pozlarını ve tepki karelerini üretir."""
from math import cos, radians, sin
import json
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

from v2_hayvan import ROOT, SOURCE, OUTPUT

AV = ROOT / 'public/av'
SIZE = 512
POSITIONS = {
    'dog-side': (290, 276, 201, 210),
    'elephant-reach': (177, 222, 326, 243),
    'parrot-shoulder': (248, 300, 110, 175),
}
DOG_LEGACY_RECT = (365, 343, 134, 140)


def clean(animal, *, trim=True):
    original = Image.open(SOURCE / f'{animal}.png').convert('RGBA')
    alpha = original.getchannel('A')
    # Dolgu dışındaki üretim serpintilerini ana alfa bileşeninden ayır.
    bounds = alpha.point(lambda v: 255 if v > 110 else 0)
    peak = bounds.tobytes().index(255)
    ImageDraw.floodfill(bounds, (peak % bounds.width, peak // bounds.width), 128)
    # İlk dolu piksel ayrı bir nokta olursa çizimin merkezine dön.
    if bounds.histogram()[128] < 1000:
        bounds = alpha.point(lambda v: 255 if v > 110 else 0)
        ImageDraw.floodfill(bounds, (bounds.width // 2, bounds.height // 2), 128)
    keep = bounds.point(lambda v: 255 if v == 128 else 0).filter(ImageFilter.MaxFilter(7))
    original.putalpha(ImageChops.multiply(alpha, keep))
    return original.crop(original.getbbox()) if trim else original


def place(pet, rect, size=SIZE):
    x, y, w, h = rect
    scene = Image.new('RGBA', (size, size))
    scene.alpha_composite(pet.resize((w, h), Image.Resampling.LANCZOS), (x, y))
    return scene


def save(image, route):
    image.save(AV / route, lossless=True, method=4)


def smooth(start, end, n):
    t = min(1, max(0, (n - start) / (end - start)))
    return t * t * (3 - 2 * t)


def rotate_point(x, y, ox, oy, angle):
    angle = radians(angle)
    return (ox + (x - ox) * cos(angle) - (y - oy) * sin(angle),
            oy + (x - ox) * sin(angle) + (y - oy) * cos(angle))


def mesh_warp(image, source):
    # Mesh noktaları hedef koordinatlardan kaynağa gider. Yumuşak geçiş
    # başı, kuyruğu, kanadı veya hortumu oynatırken eklem yerini sabit tutar.
    grid = []
    for y in range(0, SIZE, 4):
        for x in range(0, SIZE, 4):
            box = (x, y, x + 4, y + 4)
            quad = ((x, y), (x, y + 4), (x + 4, y + 4), (x + 4, y))
            grid.append((box, tuple(value for p in quad for value in source(*p))))
    return image.convert('RGBa').transform(image.size, Image.Transform.MESH, grid, Image.Resampling.BICUBIC).convert('RGBA')


def dog_motion(image, head, tail):
    left, top, width, height = POSITIONS['dog-side']
    old_left, old_top, old_width, old_height = DOG_LEGACY_RECT
    sx, sy = width / old_width, height / old_height

    def source(x, y):
        x, y = old_left + (x - left) / sx, old_top + (y - top) / sy
        tilt = head * (1 - smooth(402, 421, y))
        wag = tail * smooth(450, 479, x) * smooth(390, 408, y) * (1 - smooth(442, 459, y))
        x, y = rotate_point(*rotate_point(x, y, 427, 410, tilt), 471, 450, wag)
        return left + (x - old_left) * sx, top + (y - old_top) * sy

    return mesh_warp(image, source)


def elephant_motion(image, lift):
    def source(x, y):
        # Elin değdiği alt kenar sabit kalırken hortumun ucu yukarı kıvrılır.
        tip = (1 - smooth(187, 226, x)) * smooth(279, 309, y) * (1 - smooth(386, 399, y))
        return x - lift * .48 * tip, y + lift * tip
    return mesh_warp(image, source)


def parrot_motion(image, angle):
    # Aynı çizimin kanadından karşı tarafta görünen tüyleri çıkar.
    source = Image.open(SOURCE / 'parrot.png').convert('RGBA')
    mask = Image.new('L', source.size)
    ImageDraw.Draw(mask).polygon([
        (602, 510), (660, 512), (710, 563), (752, 634), (767, 658), (783, 695),
        (787, 718), (781, 732), (798, 773), (807, 817), (799, 834), (781, 845),
        (749, 843), (716, 834), (677, 820), (645, 804), (607, 781), (577, 757),
        (550, 733), (529, 705), (513, 672), (501, 639), (496, 608), (498, 581),
        (512, 551), (532, 530), (560, 515),
    ], fill=255)
    source.putalpha(ImageChops.multiply(source.getchannel('A'), mask))
    wing = source.crop(source.getbbox())
    under = place(wing, (302, 362, 61, 66)).rotate(angle, Image.Resampling.BICUBIC, center=(320, 377))
    under.alpha_composite(image)
    return under


def dog_cradles():
    # Kucak uyarlamasında çocuk kollarıyla birlikte eski galeriye,
    # yalnız kanonik köpek ise v2 önkolunun altına gider.
    legacy = Image.open(SOURCE / 'dog-cradle-legacy.png').convert('RGBA')
    legacy = legacy.resize((640, 640), Image.Resampling.LANCZOS)
    save(legacy, 'pose/dog-cradle.webp')
    mask = Image.new('L', (1280, 1280))
    silhouette = [
        (428, 282), (450, 280), (469, 292), (494, 314), (517, 347), (536, 382),
        (535, 407), (525, 430), (507, 443), (491, 448), (475, 445), (468, 443),
        (465, 454), (456, 461), (446, 466), (432, 469), (420, 467), (416, 464),
        (419, 475), (416, 485), (409, 492), (396, 498), (383, 499), (373, 495),
        (368, 500), (361, 508), (348, 517), (333, 522), (297, 523), (267, 521),
        (260, 516), (256, 507), (254, 492), (256, 473), (262, 456), (268, 453),
        (268, 460), (278, 446), (290, 438), (300, 432), (307, 432), (305, 441),
        (301, 452), (302, 462), (312, 445), (325, 435), (338, 423), (349, 411),
        (354, 405), (347, 401), (340, 394), (335, 386), (332, 373), (333, 361),
        (340, 350), (349, 342), (362, 331), (374, 318), (383, 310), (397, 302),
        (413, 300), (415, 296), (424, 291),
    ]
    ImageDraw.Draw(mask).polygon([(x * 2, y * 2) for x, y in silhouette], fill=255)
    mask = mask.resize(legacy.size, Image.Resampling.LANCZOS)
    legacy.putalpha(ImageChops.multiply(legacy.getchannel('A'), mask))
    pet = legacy.crop(legacy.getbbox())
    save(place(pet, (163, 294, 224, 195)), 'pose/v2/cradle-dog-pet.webp')


def build(animals=()):
    manifest = json.loads((OUTPUT / 'manifest.json').read_text())
    motions = {
        'dog-side': (dog_motion, ((7, 17), (-4, -13))),
        'elephant-reach': (elephant_motion, ((14,), (27,))),
        'parrot-shoulder': (parrot_motion, ((76,), (117,))),
    }
    for name, rect in POSITIONS.items():
        animal = name.split('-')[0]
        if animals and animal not in animals:
            continue
        pet = clean(animal)
        card = pet.copy()
        card.thumbnail((226, 226), Image.Resampling.LANCZOS)
        save(place(card, ((256 - card.width) // 2, (256 - card.height) // 2, card.width, card.height), 256),
             f'pet/{animal}.webp')
        scene = place(pet, rect)
        if animal == 'parrot':
            scene = scene.rotate(-12, Image.Resampling.BICUBIC, center=(286, 435))
        art = manifest['encounters'][name]
        save(scene, art['rest'])
        motion, parameters = motions[name]
        for path, args in zip(art['reaction']['frames'], parameters, strict=True):
            save(motion(scene, *args), path)

        if animal == 'dog':
            # Eski temas katmanı aynı kanonik çizimin 512 px yerel tuvalidir.
            placement = json.loads((AV / 'pose/hero/placement.json').read_text())['dog-side']
            shift = json.loads((AV / 'pose/contact/manifest.json').read_text())['xShift']
            x = round((placement['x'] + shift) * SIZE)
            y = round(placement['y'] * SIZE)
            length = round(placement['size'] * SIZE)
            legacy_scene = place(pet, DOG_LEGACY_RECT)
            save(legacy_scene.crop((x, y, x + length, y + length)).resize((512, 512), Image.Resampling.LANCZOS), placement['pet'])
            dog_cradles()


if __name__ == '__main__':
    build(sys.argv[1:])

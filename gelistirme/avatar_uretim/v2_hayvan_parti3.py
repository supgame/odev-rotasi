"""Parti 3'ün kanonik PNG'lerinden kart, poz ve tepki WebP'lerini üretir."""
import argparse
import json

from PIL import Image, ImageDraw, ImageFilter

from v2_hayvan import OUTPUT, SOURCE
from v2_hayvan_parti2 import AV, clean, mesh_warp, place, rotate_point, save, smooth


REACH = {
    # Kutu, Akış T'nin ortak el katmanına göre 512 px sahne koordinatlarında.
    'horse': ((312, 313, 153, 171), 'Atın burnunu sev', 'Hiii!'),
    'unicorn': ((294, 277, 191, 204), 'Unicorn’un burnunu sev', 'Pırıl!'),
    'trex': ((313, 279, 172, 203), 'T-Rex ile çak yap', 'Raawr!'),
    'kuromi': ((318, 246, 173, 235), 'Kuromi’nin elini tut', 'Hihi!'),
}
UPDATED = ('lion', 'horse', 'trex')


def bezier(start, first, second, end):
    for step in range(25):
        t = step / 24
        u = 1 - t
        yield tuple(round(u**3 * a + 3 * u**2 * t * b + 3 * u * t**2 * c + t**3 * d)
                    for a, b, c, d in zip(start, first, second, end))


def lion_cradle(art, crop):
    rect = (215, 246, 141, 227)
    base = place(art.crop(crop), rect)
    # ImageGen tepki çizimini buruna hizala. Yalnız ağız içindeki yumuşak
    # geçişli alanı birleştir, ana çizimin silueti ve yelesi hep sabit kalsın.
    generated = clean('lion-roar', trim=False)
    mouth = (338, 424, 515, 520)
    patch = generated.crop(tuple(n + offset for n, offset in zip(mouth, (2, 4, 2, 4), strict=True)))
    blend = Image.new('L', patch.size)
    ImageDraw.Draw(blend).rounded_rectangle((8, 4, patch.width - 9, patch.height - 5), radius=12, fill=255)
    reaction = art.copy()
    reaction.paste(patch, mouth[:2], blend.filter(ImageFilter.GaussianBlur(3)))
    # Tam örtüşen alanı ayrı görüntüye al; animasyon yalnız ağızda oynar.
    detail_box = (231, 316, 271, 340)
    detail = isolate(base, detail_box)
    roar = isolate(place(reaction.crop(crop), rect), detail_box)
    routes = {}
    for key, name, layer in [('pet', 'pet', base), ('detail', 'detail', detail), ('reactionDetail', 'roar', roar)]:
        path = f'pose/v2/cradle-lion-{name}.webp'
        save(layer, path)
        routes[key] = path
    return {
        **routes, 'petRect': list(rect),
        'reaction': {'type': 'roar', 'pivot': [249, 326], 'label': 'Aslana dokun', 'reply': 'Rrr!'},
    }


def isolate(scene, box):
    layer = Image.new('RGBA', scene.size)
    layer.paste(scene.crop(box), box[:2])
    return layer


def horse_nod(scene, angle):
    def source(x, y):
        # Burnun ele değdiği yer sabit. Üst yele başla birlikte daha geniş salınır.
        neck = (1 - smooth(373, 402, x)) * (1 - smooth(378, 416, y))
        mane = smooth(350, 380, x) * (1 - smooth(383, 402, x)) * (1 - smooth(375, 402, y))
        return rotate_point(x, y, 316, 374, angle * neck + angle * mane * .55)
    return mesh_warp(scene, source)


def unicorn_spark(scene, phase):
    frame = scene.copy()
    draw = ImageDraw.Draw(frame)
    points = ((310, 273, 7), (334, 265, 4), (325, 288, 3)) if phase == 0 else (
        (305, 259, 4), (336, 248, 6), (326, 276, 7), (350, 272, 3))
    for x, y, r in points:
        draw.polygon([(x, y-r), (x+2, y-2), (x+r, y), (x+2, y+2),
                      (x, y+r), (x-2, y+2), (x-r, y), (x-2, y-2)],
                     fill='#fff7cd', outline='#d39e4e')
    return frame


def trex_jump(scene, lift, wag, keep_contact):
    def source(x, y):
        # Pati ilk karede elin üstünde kalır. İkinci karede yavru yerden sıçrar.
        anchored = keep_contact * (1 - smooth(320, 353, x)) * smooth(347, 357, y) * (1 - smooth(379, 389, y))
        tail = smooth(437, 483, x) * smooth(376, 396, y) * (1 - smooth(431, 451, y))
        return x, y + lift * (1 - anchored) + wag * tail
    return mesh_warp(scene, source)


def kuromi_wink(art):
    frame = art.copy()
    # Gözün çevresindeki fildişi tonu, aynı yüzün göz altından alınır.
    box = (490, 512, 619, 621)
    patch = art.crop((490, 621, 619, 656)).resize((box[2]-box[0], box[3]-box[1]), Image.Resampling.BICUBIC)
    blend = Image.new('L', patch.size)
    ImageDraw.Draw(blend).rectangle((8, 8, patch.width-9, patch.height-9), fill=255)
    frame.paste(patch, box[:2], blend.filter(ImageFilter.GaussianBlur(4)))
    ImageDraw.Draw(frame).line(list(bezier((514, 562), (530, 542), (551, 539), (573, 550))),
                               fill='#4c3228', width=8, joint='curve')
    return frame


def kuromi_wag(scene, wag):
    def source(x, y):
        tail = smooth(438, 463, x) * smooth(399, 415, y) * (1 - smooth(448, 470, y))
        return x, y + wag * tail
    return mesh_warp(scene, source)


def reactions(animal, scene, art, crop, rect):
    if animal == 'horse':
        return [horse_nod(scene, angle) for angle in (9, -7)]
    if animal == 'unicorn':
        return [unicorn_spark(scene, i) for i in range(2)]
    if animal == 'trex':
        return [trex_jump(scene, 4, -9, True), trex_jump(scene, 16, 13, False)]
    wink = place(kuromi_wink(art).crop(crop), rect)
    return [kuromi_wag(wink, 9), kuromi_wag(scene, -8)]


def write_held_frames(animal, rest, frames, held, scene):
    x1, y1, x2, y2 = scene.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
    held[animal] = {
        'rest': rest, 'frames': frames,
        'bounds': [x1 / scene.width, y1 / scene.height, (x2 - x1) / scene.width, (y2 - y1) / scene.height],
    }


def build(animals=('lion', *REACH)):
    path = OUTPUT / 'manifest.json'
    manifest = json.loads(path.read_text())
    held_path = AV / 'held/pet-frames.json'
    held = json.loads(held_path.read_text())
    for animal in animals:
        art = clean(animal, trim=False)
        crop = art.getbbox()
        pet = art.crop(crop)

        card = pet.copy()
        if animal in UPDATED:
            # Eski Faz 4 paketleyicisi tekrar çalışırsa aynı çizimi kullanır.
            card.thumbnail((472, 472), Image.Resampling.LANCZOS)
            master = place(card, ((512-card.width)//2, (512-card.height)//2, card.width, card.height))
            master.save(SOURCE.parent / 'pet' / f'{animal}.png')
            if animal == 'lion':
                master.save(SOURCE.parent / 'pet_poz/lion.png')
            card = master.resize((256, 256), Image.Resampling.LANCZOS)
        else:
            card.thumbnail((236, 236), Image.Resampling.LANCZOS)
            card = place(card, ((256-card.width)//2, (256-card.height)//2, card.width, card.height), 256)
        save(card, f'pet/{animal}.webp')
        if animal == 'lion':
            cradle = lion_cradle(art, crop)
            manifest['companions'][animal] = cradle
            with Image.open(AV / cradle['pet']) as image:
                base = image.convert('RGBA')
            rest, roar = 'held/pet-lion-rest.webp', 'held/pet-lion-roar.webp'
            save(base, rest)
            write_held_frames(animal, rest, [roar, rest], held, base)
            with Image.open(AV / cradle['reactionDetail']) as reaction:
                base.alpha_composite(reaction.convert('RGBA'))
            save(base, roar)
            continue

        rect, label, reply = REACH[animal]
        rest = f'pose/v2/{animal}-reach.webp'
        frames = [f'pose/v2/{animal}-reach-react-{i}.webp' for i in (1, 2)]
        scene = place(pet, rect)
        save(scene, rest)
        for frame, route in zip(reactions(animal, scene, art, crop, rect), frames, strict=True):
            save(frame, route)
        manifest['encounters'][f'{animal}-reach'] = {
            'rest': rest, 'box': [0, 0, 1], 'target': [round(n/512, 6) for n in rect],
            'reaction': {'label': label, 'reply': reply, 'frames': frames},
        }
        if animal in UPDATED:
            write_held_frames(animal, rest, frames, held, scene)
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    held_path.write_text(json.dumps(held, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    all_animals = ('lion', *REACH)
    parser.add_argument('--animals', nargs='+', choices=all_animals, default=all_animals)
    build(parser.parse_args().animals)

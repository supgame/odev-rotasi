"""Parti 3'ün kanonik PNG'lerinden kart, poz ve tepki WebP'lerini üretir."""
import json

from PIL import Image, ImageDraw, ImageFilter

from v2_hayvan import OUTPUT
from v2_hayvan_parti2 import AV, clean, mesh_warp, place, rotate_point, save, smooth


REACH = {
    # Kutu, Akış T'nin ortak el katmanına göre 512 px sahne koordinatlarında.
    'horse': ((313, 279, 172, 205), 'Tayın burnunu sev', 'Hiii!'),
    'unicorn': ((294, 277, 191, 204), 'Unicorn’un burnunu sev', 'Pırıl!'),
    'trex': ((315, 282, 172, 200), 'T-Rex ile çak yap', 'Raawr!'),
    'kuromi': ((318, 246, 173, 235), 'Kuromi’nin elini tut', 'Hihi!'),
}


def bezier(start, first, second, end):
    for step in range(25):
        t = step / 24
        u = 1 - t
        yield tuple(round(u**3 * a + 3 * u**2 * t * b + 3 * u * t**2 * c + t**3 * d)
                    for a, b, c, d in zip(start, first, second, end))


def lion_cradle(art, crop):
    # Yalnız ağız ve çevresini değiştir. Yele ve taşıyan önkol sabit kalır.
    rect = (200, 246, 173, 227)
    base = place(art.crop(crop), rect)
    reaction = art.copy()
    pen = ImageDraw.Draw(reaction)
    upper = list(bezier((396, 541), (425, 568), (463, 563), (489, 540)))
    lower = list(bezier((489, 540), (485, 578), (447, 625), (396, 541)))
    tongue = list(bezier((425, 576), (439, 561), (458, 567), (467, 575)))
    tongue += list(bezier((467, 575), (453, 589), (438, 586), (425, 576)))
    pen.polygon(upper + lower, fill='#6e362b')
    pen.polygon(tongue, fill='#dd877e')
    pen.line(upper + lower, fill='#603a24', width=5, joint='curve')

    # Ayrıntıyı ölçeklemeden sonra ayır; iki ayrı yeniden örnekleme dikiş yapmasın.
    mouth = (217, 323, 264, 350)
    detail = Image.new('RGBA', base.size)
    detail.paste(base.crop(mouth), mouth[:2])
    roar = Image.new('RGBA', base.size)
    roar.paste(place(reaction.crop(crop), rect).crop(mouth), mouth[:2])
    routes = {}
    for key, name, layer in [('pet', 'pet', base), ('detail', 'detail', detail), ('reactionDetail', 'roar', roar)]:
        path = f'pose/v2/cradle-lion-{name}.webp'
        save(layer, path)
        routes[key] = path
    return {
        **routes, 'petRect': list(rect),
        'reaction': {'type': 'roar', 'pivot': [243, 328], 'label': 'Aslana dokun', 'reply': 'Rrr!'},
    }


def horse_nod(scene, angle):
    def source(x, y):
        # Burnun ele değdiği yer sabit. Üst yele başla birlikte daha geniş salınır.
        neck = (1 - smooth(410, 452, x)) * (1 - smooth(368, 415, y))
        mane = smooth(378, 425, x) * (1 - smooth(426, 459, x)) * (1 - smooth(351, 395, y))
        return rotate_point(x, y, 319, 376, angle * neck + angle * mane * .55)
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


def build():
    path = OUTPUT / 'manifest.json'
    manifest = json.loads(path.read_text())
    for animal in ('lion', *REACH):
        art = clean(animal, trim=False)
        crop = art.getbbox()
        pet = art.crop(crop)

        card = pet.copy()
        card.thumbnail((236, 236), Image.Resampling.LANCZOS)
        save(place(card, ((256-card.width)//2, (256-card.height)//2, card.width, card.height), 256),
             f'pet/{animal}.webp')
        if animal == 'lion':
            manifest['companions'][animal] = lion_cradle(art, crop)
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
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    build()

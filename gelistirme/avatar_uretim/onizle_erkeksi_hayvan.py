"""Üretim katmanlarından, tarayıcısız 160 px hayvan önizlemesi hazırlar."""
import json
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(ROOT / 'gelistirme' / path) for path in ('hayvan_parti', 'elimde_v2')]
import kontrol_parti1 as pil  # noqa: E402
import kontrol_parti3 as scenes  # noqa: E402
from kontrol import compose_held  # noqa: E402

OUT = HERE / 'kaynak/onizleme_erkeksi_hayvan.png'
OLD = HERE / 'kaynak/imagegen/erkeksi_hayvan/eski/kart'
SIZE = 512
CELL = 160
CELL_H = 182
ANIMALS = {'lion': 'Aslan', 'horse': 'At', 'trex': 'T-Rex'}
POSES = {'side': 'Yanımda', 'hug': 'Kucak', 'reach': 'Uzanma', 'football': 'Top',
         'book': 'Kitap', 'kite': 'Uçurtma', 'toycar': 'Araba', 'flower': 'Çiçek'}
CLOTHES = {'clothes_tshirt': 'Tişört', 'clothes_overalls': 'Tulum', 'clothes_football': 'Forma'}


def placed(src, left, top, width):
    layer = Image.new('RGBA', (SIZE, SIZE))
    extent = round(width * SIZE)
    layer.alpha_composite(pil.load(src).resize((extent, extent), Image.Resampling.LANCZOS),
                          (round(left * SIZE), round(top * SIZE)))
    return layer


def render(record, card, background, masks, outer):
    animal, pose = record['animal'], record['pose']
    mask = masks[pose]
    if pose == 'hug':
        layers = record['pilotParts']
        assert layers['reactionDetail']
        reaction = [*layers['base'], *layers['reactionDetail'], *layers['accessory'], *layers['front']]
        pet = scenes.compose_avatar([layers['base'][-1]], stage=record.get('stage'))
        verify_pet(pet, mask, outer, 'aslan kucak')
        return [finish(scenes.compose_avatar(parts, record['pilotJaw'], record.get('stage')),
                       background, mask) for parts in (record['parts'], reaction)]
    if pose == 'reach':
        encounter = record['encounter']
        routes = [encounter['rest'], *encounter['reaction']['frames']]
        scenes.contact_measure(record)
        grounded = background.copy()
        scenes.draw_ground(grounded, {'ground': record['ground'][:2]}, mask)
        frames = []
        for route in routes:
            pet = Image.new('RGBA', (SIZE, SIZE))
            scenes.draw_encounter(pet, encounter, route)
            verify_pet(pet, mask, outer, route)
            frames.append(finish(scenes.encounter_layers(record, route), grounded, mask))
        return frames
    if pose == 'side':
        width = .34 if animal == 'trex' else .33
        pet = placed(card, .81 - width / 2, 1 - .065 - width, width)
        verify_pet(pet, mask, outer, card)
        grounded = background.copy()
        scenes.draw_ground(grounded, {'ground': [83, 7]}, mask)
        frame = scenes.encounter_layers({**record, 'animal': ''})
        frame.alpha_composite(pet)
        return [finish(frame, grounded, mask)]

    held_pet = record['heldPet']
    reaction = record['heldPetReaction']
    blank = Image.new('RGBA', (SIZE, SIZE))
    frames = []
    for route in (reaction['rest'], *reaction['frames']):
        pet = placed(route, held_pet['left'], 1 - held_pet['bottom'] - held_pet['width'], held_pet['width'])
        verify_pet(pet, mask, outer, route)
        frame = compose_held({**record, 'kid': record['parts'], 'petSrc': route}, {}, blank)
        frames.append(finish(frame, background, mask))
    return frames


def verify_pet(pet, mask, outer, route):
    silhouette = pet.getchannel('A').point(lambda a: 255 if a >= 64 else 0)
    assert silhouette.getbbox(), f'Boş hayvan katmanı: {route}'
    assert not ImageChops.subtract(silhouette, ImageChops.multiply(mask, outer)).getbbox(), (
        f'Hayvan kadraj dışına taşıyor: {route}')


def finish(frame, background, mask):
    result = background.copy()
    result.alpha_composite(scenes.apply_mask(frame, mask))
    return result


def cell(image, title):
    canvas = Image.new('RGB', (CELL, CELL_H), (232, 238, 230))
    image = image.convert('RGBA').resize((CELL, CELL), Image.Resampling.LANCZOS)
    canvas.paste(image.convert('RGB'), (0, CELL_H - CELL), image.getchannel('A'))
    ImageDraw.Draw(canvas).text((4, 4), title, font=pil.font(9), fill=(25, 28, 26))
    return canvas


def main():
    with tempfile.TemporaryDirectory(prefix='erkeksi-hayvan-') as tmp:
        subprocess.run(['node', str(HERE / 'onizle_erkeksi_hayvan_export.mjs'), tmp], cwd=ROOT, check=True)
        payload = json.loads((Path(tmp) / 'katmanlar.json').read_text())
    cards = payload['cards']
    background, outer, _ = scenes.avatar_masks(payload['background'])
    side_mask = scenes.rounded_mask('0%', '0 0 26% 26% / 0 0 14% 14%')
    masks = dict.fromkeys(POSES, scenes.rounded_mask('0 2% 1%', '0 0 22% 22% / 0 0 15% 15%'))
    masks.update(side=side_mask, football=side_mask, hug=scenes.css_clip('.av-v2'),
                 reach=scenes.css_clip('.av-clip-encounter'))
    records = sorted(payload['records'], key=lambda r: (
        list(ANIMALS).index(r['animal']), list(POSES).index(r['pose']),
        list(CLOTHES).index(r['clothes']), r['skin'] != 'skin_light'))
    assert Counter(record['animal'] for record in records) == dict.fromkeys(ANIMALS, 42)

    cells = []
    for animal, label in ANIMALS.items():
        with Image.open(OLD / f'{animal}.webp') as old:
            cells.append(cell(old, f'{label} · Eski kart'))
        cells.append(cell(pil.load(cards[animal]), f'{label} · Yeni kart'))

    columns = 6
    for record in records:
        animal, pose = record['animal'], record['pose']
        skin = 'Açık' if record['skin'] == 'skin_light' else 'Koyu'
        title = f'{ANIMALS[animal]} · {POSES[pose]} · {CLOTHES[record["clothes"]]} · {skin}'
        frames = render(record, cards[animal], background, masks, outer)
        for index, frame in enumerate(frames):
            label = f'{title} · {index + 1}' if len(frames) > 1 else title
            cells.append(cell(frame, label))
    assert len(cells) == 342
    rows = (len(cells) + columns - 1) // columns
    sheet = Image.new('RGB', (columns * CELL, rows * CELL_H), (35, 38, 36))
    for index, panel in enumerate(cells):
        sheet.paste(panel, ((index % columns) * CELL, (index // columns) * CELL_H))
    sheet.save(OUT, optimize=True)
    print(f'{OUT}: {len(records)} sahne, {len(cells) - 6} sahne karesi, 6 dükkân kartı.')


if __name__ == '__main__':
    main()

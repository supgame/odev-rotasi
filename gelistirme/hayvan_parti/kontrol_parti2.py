"""Render headless Pillow review sheets from production sceneParts records.

Run `node gelistirme/hayvan_parti/kontrol_parti2_export.mjs` first. This applies
the same deterministic image compositing math as the parti1 checker. It does not
capture a browser render.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from io import BytesIO
from math import cos, hypot, radians, sin
from pathlib import Path
import subprocess

from PIL import Image, ImageChops, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
AV = ROOT / 'public/av'
OUT = ROOT / 'gelistirme/hayvan_parti/kontrol2'
SIZE = 512
CELL = 180
BG = (232, 238, 230, 255)
sys.path.insert(0, str(Path(__file__).resolve().parent))
import kontrol_parti1 as pil  # noqa: E402

ANIMALS = ('dog', 'parrot', 'elephant')
SKINS = ('skin_light', 'skin_wheat', 'skin_brown', 'skin_tan', 'skin_dark')
HAIRS = ('hair_short', 'hair_straight_long', 'hair_headscarf')


def baseline(path: str) -> Image.Image:
    data = subprocess.check_output(['git', 'show', f'f381605:{path}'], cwd=ROOT)
    return Image.open(BytesIO(data)).convert('RGBA')


def kid_box(record: dict) -> tuple[int, int, int]:
    box = record.get('kidBox')
    if isinstance(box, dict):
        x, y = box.get('x', 0), box.get('y', 0)
        width = box.get('width', box.get('size', 1))
    elif isinstance(box, (list, tuple)) and len(box) >= 3:
        x, y, width = box[:3]
    else:
        x, y, width = -.225, .035, 1.16
    return round(float(x) * SIZE), round(float(y) * SIZE), max(1, round(float(width) * SIZE))


def draw_encounter(frame: Image.Image, encounter: dict, asset: str | Image.Image | None = None) -> None:
    if not encounter:
        return
    x, y, width = encounter['box']
    image = asset.copy() if isinstance(asset, Image.Image) else pil.load(asset or encounter['rest'])
    extent = round(float(width) * SIZE)
    image = image.resize((extent, extent), Image.Resampling.LANCZOS)
    frame.alpha_composite(image, (round(float(x) * SIZE), round(float(y) * SIZE)))


def panel(frame: Image.Image) -> Image.Image:
    background = Image.new('RGBA', frame.size, BG)
    background.alpha_composite(pil.clip_avatar_panel(frame))
    return background


def encounter_layers(record: dict, asset: str | Image.Image | None = None) -> Image.Image:
    frame = Image.new('RGBA', (SIZE, SIZE))
    child = pil.compose_parts(record['parts'], stage=record.get('stage'))
    x, y, width = kid_box(record)
    child = child.resize((width, width), Image.Resampling.LANCZOS)
    frame.alpha_composite(child, (x, y))
    draw_encounter(frame, record['encounter'], asset)
    return frame


def render_new(record: dict, asset: str | None = None) -> Image.Image:
    return panel(encounter_layers(record, asset))


def home_card(record: dict, art: Image.Image | None = None) -> Image.Image:
    # .av-bg: 15% 2% 1% inset, elliptical corners and the default BG.none.
    left, top, right, bottom = [round(value * SIZE) for value in (.02, .15, .98, .99)]
    width, height = right - left, bottom - top
    card = Image.new('RGBA', (width, height))
    dx, dy = sin(radians(160)), -cos(radians(160))
    span = width * abs(dx) + height * abs(dy)
    for y in range(height):
        rx, ry = (.46, .36) if y < height / 2 else (.22, .18)
        for x in range(width):
            u, v = min(x, width - 1 - x) / width, min(y, height - 1 - y) / height
            if hypot(max(0, 1 - u / rx), max(0, 1 - v / ry)) > 1:
                continue
            t = ((x - width / 2) * dx + (y - height / 2) * dy) / span + .5
            card.putpixel((x, y), (255, round(244 - 20 * t), round(214 - 36 * t), 255))

    frame = Image.new('RGBA', (SIZE, SIZE), (248, 252, 255, 255))
    frame.alpha_composite(card, (left, top))
    # .av-companion-ground, below the child and animal within the same crop.
    cx, bottom = record.get('ground', (83, 3.5))
    sw, sh = round(.28 * SIZE), round(.05 * SIZE)
    shadow = Image.new('RGBA', (sw, sh))
    for y in range(sh):
        for x in range(sw):
            radius = hypot(2 * x / sw - 1, 2 * y / sh - 1)
            shadow.putpixel((x, y), (87, 58, 37, round(76 * max(0, 1 - radius / .72))))
    frame.alpha_composite(shadow, (round(cx / 100 * SIZE - sw / 2), round((1 - bottom / 100) * SIZE - sh / 2)))
    frame.alpha_composite(pil.clip_avatar_panel(encounter_layers(record, art)))
    return frame


def render_old(record: dict, old_pet: Image.Image) -> Image.Image:
    old = record['old']
    frame = Image.new('RGBA', (SIZE, SIZE), BG)
    if contact := old.get('contact'):
        draw_encounter(frame, {'box': [contact['x'], contact['y'], contact['size']]}, old_pet)
    child = pil.compose_parts(old['parts'])
    x, y, width = kid_box(old)
    child = child.resize((width, width), Image.Resampling.LANCZOS)
    frame.alpha_composite(child, (x, y))
    if not contact:
        width = .34 if record['animal'] == 'elephant' else .33
        pet_size = round(SIZE * width)
        pet = old_pet.resize((pet_size, pet_size), Image.Resampling.LANCZOS)
        frame.alpha_composite(pet, (round((.81 - width / 2) * SIZE), round((1 - .065 - width) * SIZE)))
    return panel(frame)


def verify_contact(record: dict) -> None:
    x, y, width = kid_box(record)
    hand = pil.render_part(record['grip']['hand']).resize((width, width), Image.Resampling.LANCZOS)
    placed = Image.new('RGBA', (SIZE, SIZE))
    placed.alpha_composite(hand, (x, y))
    encounter = record['encounter']
    for route in (encounter['rest'], *encounter['reaction']['frames']):
        frame = Image.new('RGBA', (SIZE, SIZE))
        draw_encounter(frame, encounter, route)
        animal = frame.getchannel('A')
        contact = ImageChops.multiply(placed.getchannel('A'), animal)
        assert sum(contact.histogram()[127:]) > 0, f'{route} teması yok · {record["key"]}'
        visible = ImageChops.subtract(placed.getchannel('A'), animal)
        assert sum(visible.histogram()[127:]) > 0, f'{route} eli örtüyor · {record["key"]}'


def css_rule(path: str, selector: str) -> str:
    css = (ROOT / path).read_text()
    return re.search(rf'{re.escape(selector)}\s*\{{([^}}]+)\}}', css)[1]


def css_lengths(value: str) -> list[float]:
    values = [float(term.removesuffix('%')) for term in value.split()]
    if len(values) == 1:
        return values * 4
    if len(values) == 3:
        return [*values, values[1]]
    assert len(values) == 4
    return values


def rounded_mask(inset: str, radius: str, border: float = 0) -> Image.Image:
    top, right, bottom, left = [value * SIZE / 100 for value in css_lengths(inset)]
    width, height = SIZE - left - right, SIZE - top - bottom
    horizontal, vertical = radius.split('/')
    rx = [value * width / 100 for value in css_lengths(horizontal)]
    ry = [value * height / 100 for value in css_lengths(vertical)]
    mask = Image.new('L', (SIZE, SIZE))
    draw = ImageDraw.Draw(mask)
    for y in range(round(top + border), round(SIZE - bottom - border)):
        def corner_offset(index: int, depth: float) -> float:
            r_x, r_y = max(0, rx[index] - border), max(0, ry[index] - border)
            if depth >= r_y:
                return 0
            return r_x * (1 - (1 - (1 - depth / r_y) ** 2) ** .5)

        upper = y + .5 - top - border
        lower = SIZE - bottom - border - y - .5
        x1 = left + border + max(corner_offset(0, max(upper, 0)), corner_offset(3, max(lower, 0)))
        x2 = SIZE - right - border - max(corner_offset(1, max(upper, 0)), corner_offset(2, max(lower, 0)))
        draw.line((round(x1), y, round(x2) - 1, y), fill=255)
    return mask


def css_clip(selector: str) -> Image.Image:
    inset, radius = re.search(r'clip-path: inset\(([^)]+)\)', css_rule('src/avatar/poseV2.css', selector))[1].split(' round ')
    return rounded_mask(inset, radius)


def apply_mask(image: Image.Image, mask: Image.Image) -> Image.Image:
    image.putalpha(ImageChops.multiply(image.getchannel('A'), mask))
    return image


def real_card_sheet(payload: dict) -> None:
    # StudentApp renders a 240 px Avatar. The mirror and shop use the same CSS
    # geometry at their own sizes. This reproduces that geometry in Pillow.
    index_css = 'src/index.css'
    backdrop = css_rule(index_css, '.avatar.with-pet .av-bg')
    inset = re.search(r'inset: ([^;]+)', backdrop)[1]
    radius = re.search(r'border-radius: ([^;]+)', backdrop)[1]
    border_width, border_color = re.search(r'border: (\d+)px solid (#[\da-f]+)', backdrop).groups()
    angle, start, end = re.fullmatch(r'linear-gradient\((\d+)deg,(#[\da-f]+),(#[\da-f]+)\)', payload['background']).groups()
    start, end = ImageColor.getrgb(start), ImageColor.getrgb(end)
    top, right, bottom, left = [value * SIZE / 100 for value in css_lengths(inset)]
    width, height = SIZE - left - right, SIZE - top - bottom
    dx, dy = sin(radians(int(angle))), -cos(radians(int(angle)))
    span = width * abs(dx) + height * abs(dy)
    card = Image.new('RGBA', (SIZE, SIZE))
    for y in range(round(top), round(SIZE - bottom)):
        for x in range(round(left), round(SIZE - right)):
            ratio = ((x + .5 - left - width / 2) * dx + (y + .5 - top - height / 2) * dy) / span + .5
            card.putpixel((x, y), (*[round(a + (b - a) * ratio) for a, b in zip(start, end)], 255))
    outer = rounded_mask(inset, radius)
    inner = rounded_mask(inset, radius, int(border_width) * SIZE / 240)
    sky = re.search(r'--sky-2: (#[\da-f]+)', (ROOT / index_css).read_text())[1]
    background = Image.new('RGBA', card.size, sky)
    background.alpha_composite(apply_mask(card, outer))
    background.alpha_composite(apply_mask(Image.new('RGBA', card.size, border_color), ImageChops.subtract(outer, inner)))

    encounter_mask = css_clip('.av-clip-encounter')
    parrot_radius = re.search(r'border-radius: ([^;]+)', css_rule(index_css, '.av-clip'))[1]
    parrot_mask = rounded_mask('0', parrot_radius)
    items = []
    key = 'variant:skin_wheat:hair_short'
    for animal, title in (('dog', 'Köpek'), ('elephant', 'Fil'), ('parrot', 'Papağan')):
        record = find_record(payload['records'], animal, key)
        encounter = record['encounter']
        mask = parrot_mask if animal == 'parrot' else encounter_mask
        safe_area = ImageChops.multiply(mask, outer)
        for route in (encounter['rest'], *encounter['reaction']['frames']):
            pet = Image.new('RGBA', card.size)
            draw_encounter(pet, encounter, route)
            solid = pet.getchannel('A').point(lambda value: 255 if value >= 64 else 0)
            assert not ImageChops.subtract(solid, safe_area).getbbox(), f'{route} kart kenarını aşıyor'

        frame = background.copy()
        if ground := record.get('ground'):
            cx, bottom = ground
            sw, sh = round(.28 * SIZE), round(.05 * SIZE)
            shadow = Image.new('RGBA', (sw, sh))
            for y in range(sh):
                for x in range(sw):
                    distance = hypot(2 * x / sw - 1, 2 * y / sh - 1)
                    shadow.putpixel((x, y), (87, 58, 37, round(76 * max(0, 1 - distance / .72))))
            ground_layer = Image.new('RGBA', card.size)
            ground_layer.alpha_composite(shadow, (round(cx / 100 * SIZE - sw / 2), round((1 - bottom / 100) * SIZE - sh / 2)))
            frame.alpha_composite(apply_mask(ground_layer, mask))
        frame.alpha_composite(apply_mask(encounter_layers(record), mask))
        items.append((frame, title))

    hug = background.copy()
    hug.alpha_composite(apply_mask(pil.render_hug(payload['cardHug']), css_clip('.av-v2')))
    items.append((hug, 'Kapibara · Kucak'))
    review = Image.new('RGB', (4 * 240, 264), (30, 34, 32))
    draw = ImageDraw.Draw(review)
    for column, (frame, title) in enumerate(items):
        draw.text((column * 240 + 8, 5), title, fill='white', font=pil.font(11))
        review.paste(frame.convert('RGB').resize((240, 240), Image.Resampling.LANCZOS), (column * 240, 24))
    review.save(OUT / 'kart_gercek_kadraj.png')


def label(image: Image.Image, title: str, size: int = CELL) -> Image.Image:
    image = image.convert('RGBA').resize((size, size), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, image.width, 16), fill=(30, 34, 32, 255))
    draw.text((4, 2), title, fill='white', font=pil.font(9))
    return image


def sheet(items: list[Image.Image], columns: int, cell_w: int, cell_h: int, dest: Path) -> None:
    rows = (len(items) + columns - 1) // columns
    canvas = Image.new('RGB', (columns * cell_w, rows * cell_h), 'white')
    for index, image in enumerate(items):
        image = image.convert('RGB').resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        canvas.paste(image, ((index % columns) * cell_w, (index // columns) * cell_h))
    canvas.save(dest)


def find_record(records: list[dict], animal: str, key: str) -> dict | None:
    return next((record for record in records if record['animal'] == animal and record['key'] == key), None)


def render_size_comparison(records: list[dict], previous: Path) -> None:
    old_records = json.loads((previous / 'katmanlar.json').read_text())['records']
    key = 'variant:skin_wheat:hair_short'
    items = []
    for animal, title in (('dog', 'Köpek'), ('elephant', 'Fil')):
        before = find_record(old_records, animal, key)
        after = find_record(records, animal, key)
        assert before and after
        old_asset = previous / Path(before['encounter']['rest']).name
        with Image.open(old_asset) as image:
            items.append(label(home_card(before, image.convert('RGBA')), f'{title} · Önce', 240))
        items.append(label(home_card(after), f'{title} · Sonra', 240))
    sheet(items, 2, 240, 240, OUT / 'kart_kadraj_once-sonra.png')


def main(previous: Path | None = None, real_card_only: bool = False) -> None:
    source = OUT / 'katmanlar.json'
    payload = json.loads(source.read_text())
    records, cards = payload['records'], payload['cards']
    OUT.mkdir(parents=True, exist_ok=True)
    for record in records:
        if record['animal'] in ('dog', 'elephant'):
            verify_contact(record)

    real_card_sheet(payload)
    if real_card_only:
        return

    hug = payload['hug']
    legacy_route = 'pose/dog-cradle.webp'
    v2_route = 'pose/v2/cradle-dog-pet.webp'
    legacy_old = pil.compose_parts(hug['legacyParts'], replacements={legacy_route: baseline(f'public/av/{legacy_route}')})
    legacy_new = pil.compose_parts(hug['legacyParts'])
    v2_old = pil.compose_parts(hug['parts'], hug['jawClip'], replacements={v2_route: baseline(f'public/av/{v2_route}')})
    v2_new = pil.compose_parts(hug['parts'], hug['jawClip'])
    sheet([label(pil.fitted(frame, 240), title, size=240) for frame, title in zip(
        [legacy_old, legacy_new, v2_old, v2_new], ['Eski galeri · önce', 'Eski galeri · sonra', 'V2 · önce', 'V2 · sonra'],
        strict=True)], 2, 240, 240, OUT / 'dog_kucak_eski-yeni.png')

    for animal in ANIMALS:
        outfits = [record for record in records if record['animal'] == animal and record['key'].startswith('outfit:')]
        sheet([label(render_new(record), record['key'].removeprefix('outfit:clothes_'))
               for record in outfits], 4, CELL, CELL, OUT / f'{animal}_14-kiyafet.png')

        variants = []
        for skin in SKINS:
            for hair in HAIRS:
                variants.append(find_record(records, animal, f'variant:{skin}:{hair}'))
        variants.append(find_record(records, animal, 'variant:skin_wheat:hair_afro'))
        variants.extend(find_record(records, animal, f'hat:{hat}') for hat in ('hat_pom_red', 'hat_cap_red'))
        variants = [record for record in variants if record]
        sheet([label(render_new(record), record['key'].removeprefix('variant:').removeprefix('hat:')) for record in variants],
              4, CELL, CELL, OUT / f'{animal}_ten-sac.png')

        old_pet = baseline('public/av/pose/hero/dog-side-pet.webp' if animal == 'dog' else f'public/av/{cards[animal]}')
        reference = find_record(records, animal, 'variant:skin_wheat:hair_short')
        if reference:
            pair = Image.new('RGB', (CELL * 2, CELL), BG)
            pair.paste(label(render_old(reference, old_pet), 'Önce').convert('RGB'), (0, 0))
            pair.paste(label(render_new(reference), 'Sonra').convert('RGB'), (CELL, 0))
            pair.save(OUT / f'{animal}_yan-yana.png')

        if reference:
            reaction = reference['encounter']['reaction']
            frames = [label(render_new(reference), 'Başlangıç')]
            frames.extend(label(render_new(reference, path), f'Tepki {n} · {reaction["reply"]}')
                          for n, path in enumerate(reaction['frames'], start=1))
            sheet(frames, len(frames), CELL, CELL, OUT / f'{animal}_tepki.png')

        card_path = AV / cards[animal]
        current_card = pil.fitted(card_path, 80)
        current_card.save(OUT / f'{animal}_kart_80px.png')
        old_card = baseline(f'public/av/pet/{animal}.webp')
        comparison = Image.new('RGB', (176, 112), 'white')
        draw = ImageDraw.Draw(comparison)
        draw.text((5, 1), 'ÖNCE', fill=(35, 35, 35), font=pil.font(10))
        draw.text((94, 1), 'SONRA', fill=(35, 35, 35), font=pil.font(10))
        comparison.paste(pil.fitted(old_card, 80).convert('RGB'), (3, 16))
        comparison.paste(current_card.convert('RGB'), (93, 16))
        comparison.save(OUT / f'{animal}_kart_eski-yeni.png')

    if previous:
        render_size_comparison(records, previous)
    print(f'Kontrol tablaları: {OUT}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--previous', type=Path, help='Düzeltme öncesi katmanlar.json ve temas WebP dosyalarının klasörü')
    parser.add_argument('--real-card-only', action='store_true', help='Yalnız gerçek kart kadrajını üret')
    args = parser.parse_args()
    main(args.previous, args.real_card_only)

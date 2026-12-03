"""Render headless Pillow review sheets from production avatar scene layers.

Run ``node gelistirme/hayvan_parti/kontrol_parti3_export.mjs`` first. The
compositing uses the app's layer renderer and reproduces the CSS crop. It does
not capture a browser render.
"""
from __future__ import annotations

import json
import re
import subprocess
from io import BytesIO
from math import cos, hypot, radians, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
AV = ROOT / 'public/av'
OUT = ROOT / 'gelistirme/hayvan_parti/kontrol3'
SIZE = 512
CELL = 180
BG = (232, 238, 230, 255)
import kontrol_parti1 as pil

ANIMALS = ('lion', 'horse', 'unicorn', 'trex', 'kuromi')
REACH_ANIMALS = ('horse', 'unicorn', 'trex', 'kuromi')
SKINS = ('skin_light', 'skin_wheat', 'skin_brown', 'skin_tan', 'skin_dark')
HAIRS = ('hair_short', 'hair_straight_long', 'hair_headscarf')


def compose_avatar(parts: list[dict], jaw_clip: str | None = None, stage: float | None = None) -> Image.Image:
    """Apply the production canvas transform before placing each layer."""
    if not stage or stage == 1:
        return pil.compose_parts(parts, jaw_clip)
    scene = Image.new('RGBA', (SIZE, SIZE))
    extent = round(SIZE * stage)
    offset = (round((SIZE - extent) / 2), SIZE - extent)
    for part in parts:
        adjusted = {**part}
        clips = adjusted.pop('clip', [])
        clips = [clips] if isinstance(clips, str) else [*clips]
        if adjusted.pop('clipId', None) and jaw_clip:
            clips.append(jaw_clip)
        adjusted['scale'] = part.get('scale', 1) * stage
        adjusted['scaleY'] = part.get('scaleY', part.get('scale', 1)) * stage
        adjusted['dx'] = part.get('dx', 0) * stage
        adjusted['dy'] = part.get('dy', 0) * stage + SIZE / 2 * (1 - stage)
        layer = pil.render_part(adjusted)
        for clip in clips:
            mask = Image.new('L', scene.size)
            fitted = pil.path_mask(clip, SIZE / 640).resize((extent, extent), Image.Resampling.LANCZOS)
            mask.paste(fitted, offset)
            apply_mask(layer, mask)
        scene.alpha_composite(layer)
    return scene


def baseline(path: str) -> Image.Image | None:
    """Read the pre-party-3 version of an asset; Kuromi has no old card."""
    try:
        data = subprocess.check_output(['git', 'show', f'd5dfab8:{path}'], cwd=ROOT, stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        return None
    return Image.open(BytesIO(data)).convert('RGBA')


def kid_box(record: dict) -> tuple[int, int, int]:
    box = record.get('kidBox')
    if isinstance(box, dict):
        x, y, width = box.get('x', 0), box.get('y', 0), box.get('size', 1)
    elif isinstance(box, (list, tuple)) and len(box) >= 3:
        x, y, width = box[:3]
    else:
        x, y, width = -.225, .035, 1.16
    return round(float(x) * SIZE), round(float(y) * SIZE), max(1, round(float(width) * SIZE))


def draw_encounter(frame: Image.Image, encounter: dict | None, asset: str | Image.Image | None = None) -> None:
    if not encounter:
        return
    x, y, width = encounter['box']
    image = asset.copy() if isinstance(asset, Image.Image) else pil.load(asset or encounter['rest'])
    extent = round(float(width) * SIZE)
    image = image.resize((extent, extent), Image.Resampling.LANCZOS)
    frame.alpha_composite(image, (round(float(x) * SIZE), round(float(y) * SIZE)))


def encounter_layers(record: dict, art: str | Image.Image | None = None) -> Image.Image:
    if record['animal'] == 'lion':
        return compose_avatar(record['parts'], record.get('pilotJaw'), record.get('stage'))
    frame = Image.new('RGBA', (SIZE, SIZE))
    child = compose_avatar(record['parts'], stage=record.get('stage'))
    x, y, width = kid_box(record)
    child = child.resize((width, width), Image.Resampling.LANCZOS)
    frame.alpha_composite(child, (x, y))
    draw_encounter(frame, record.get('encounter'), art)
    return frame


def render_new(record: dict, asset: str | None = None) -> Image.Image:
    return panel(encounter_layers(record, asset))


def panel(frame: Image.Image) -> Image.Image:
    background = Image.new('RGBA', frame.size, BG)
    background.alpha_composite(pil.clip_avatar_panel(frame))
    return background


def css_rule(path: str, selector: str) -> str:
    css = (ROOT / path).read_text()
    match = re.search(rf'{re.escape(selector)}\s*\{{([^}}]+)\}}', css)
    assert match, f'CSS seçicisi bulunamadı: {selector}'
    return match[1]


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
    rx, ry = [value * width / 100 for value in css_lengths(horizontal)], [value * height / 100 for value in css_lengths(vertical)]
    mask = Image.new('L', (SIZE, SIZE))
    draw = ImageDraw.Draw(mask)
    for y in range(round(top + border), round(SIZE - bottom - border)):
        def offset(index: int, depth: float) -> float:
            r_x, r_y = max(0, rx[index] - border), max(0, ry[index] - border)
            if depth >= r_y:
                return 0
            return r_x * (1 - (1 - (1 - depth / r_y) ** 2) ** .5)
        upper, lower = y + .5 - top - border, SIZE - bottom - border - y - .5
        x1 = left + border + max(offset(0, max(upper, 0)), offset(3, max(lower, 0)))
        x2 = SIZE - right - border - max(offset(1, max(upper, 0)), offset(2, max(lower, 0)))
        draw.line((round(x1), y, round(x2) - 1, y), fill=255)
    return mask


def css_clip(selector: str) -> Image.Image:
    match = re.search(r'clip-path: inset\(([^)]+)\)', css_rule('src/avatar/poseV2.css', selector))
    assert match, f'Avatar clip path missing: {selector}'
    inset, radius = match[1].split(' round ')
    return rounded_mask(inset, radius)


def apply_mask(image: Image.Image, mask: Image.Image) -> Image.Image:
    image.putalpha(ImageChops.multiply(image.getchannel('A'), mask))
    return image


def avatar_masks(background: str) -> tuple[Image.Image, Image.Image, Image.Image]:
    index_css = 'src/index.css'
    backdrop = css_rule(index_css, '.avatar.with-pet .av-bg')
    inset = re.search(r'inset: ([^;]+)', backdrop)[1]
    radius = re.search(r'border-radius: ([^;]+)', backdrop)[1]
    border_width, border_color = re.search(r'border: (\d+)px solid (#[\da-f]+)', backdrop).groups()
    angle, start, end = re.fullmatch(r'linear-gradient\((\d+)deg,(#[\da-f]+),(#[\da-f]+)\)', background).groups()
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
    background_layer = Image.new('RGBA', card.size, sky)
    background_layer.alpha_composite(apply_mask(card, outer))
    background_layer.alpha_composite(apply_mask(Image.new('RGBA', card.size, border_color), ImageChops.subtract(outer, inner)))
    return background_layer, outer, inner


def verify_head(scene: Image.Image, mask: Image.Image, record: dict) -> None:
    # Production crops the torso at the bottom; the head and shoulders have to fit.
    head = scene.getchannel('A').crop((0, 0, SIZE, round(SIZE * .78)))
    solid = head.point(lambda value: 255 if value >= 64 else 0)
    assert not ImageChops.subtract(solid, mask.crop((0, 0, *head.size))).getbbox(), (
        f'{record["animal"]} {record["key"]}: baş veya omuz kırpılıyor')
    bounds = solid.getbbox()
    assert bounds and bounds[1] >= 3, f'{record["animal"]} {record["key"]}: üst kenar payı yok'


def draw_ground(frame: Image.Image, record: dict, mask: Image.Image) -> None:
    if not record.get('ground'):
        return
    x, bottom = record['ground']
    width, height = round(SIZE * .28), round(SIZE * .05)
    patch = Image.new('RGBA', (width, height))
    for row in range(height):
        for col in range(width):
            radius = hypot(2 * col / width - 1, 2 * row / height - 1)
            patch.putpixel((col, row), (87, 58, 37, round(76 * max(0, 1 - radius / .72))))
    shadow = Image.new('RGBA', frame.size)
    shadow.alpha_composite(patch, (round(x * SIZE / 100 - width / 2), round((1 - bottom / 100) * SIZE - height / 2)))
    frame.alpha_composite(apply_mask(shadow, mask))


def real_card_sheet(payload: dict) -> dict[str, Image.Image]:
    background, outer, _ = avatar_masks(payload['background'])
    encounter_mask = css_clip('.av-clip-encounter')
    clips = {animal: encounter_mask for animal in REACH_ANIMALS}
    clips['lion'] = css_clip('.av-v2')
    items = []
    key = 'variant:skin_wheat:hair_short'
    for animal in ANIMALS:
        record = find_record(payload['records'], animal, key)
        assert record, f'240 px kart için örnek eksik: {animal}'
        mask = clips[animal]
        frame = background.copy()
        if animal in REACH_ANIMALS:
            draw_ground(frame, record, mask)
            encounter = record['encounter']
            safe_area = ImageChops.multiply(mask, outer)
            for route in (encounter['rest'], *encounter['reaction']['frames']):
                pet = Image.new('RGBA', (SIZE, SIZE))
                draw_encounter(pet, encounter, route)
                solid = pet.getchannel('A').point(lambda value: 255 if value >= 64 else 0)
                assert not ImageChops.subtract(solid, safe_area).getbbox(), f'{animal} sahnesi gerçek kart kırpımını aşıyor: {route}'
        frame.alpha_composite(apply_mask(encounter_layers(record), mask))
        items.append((frame, animal))

    review = Image.new('RGB', (5 * 240, 264), (30, 34, 32))
    draw = ImageDraw.Draw(review)
    for column, (frame, title) in enumerate(items):
        draw.text((column * 240 + 8, 5), title, fill='white', font=pil.font(11))
        review.paste(frame.convert('RGB').resize((240, 240), Image.Resampling.LANCZOS), (column * 240, 24))
    review.save(OUT / 'kart_gercek_kadraj.png')
    mirror = Image.new('RGB', (5 * 160, 160), (30, 34, 32))
    shop = Image.new('RGB', (5 * 80, 80), 'white')
    for index, (frame, animal) in enumerate(items):
        mirror.paste(frame.convert('RGB').resize((160, 160), Image.Resampling.LANCZOS), (index * 160, 0))
        card = pil.load(payload['cards'][animal]).resize((80, 80), Image.Resampling.LANCZOS)
        alpha = card.getchannel('A')
        bounds = alpha.point(lambda value: 255 if value >= 64 else 0).getbbox()
        assert bounds and min(bounds[0], bounds[1], 80 - bounds[2], 80 - bounds[3]) >= 2, f'{animal} dükkan görseli 80 px kenarına çok yakın'
        shop.paste(card.convert('RGB'), (index * 80, 0), card.getchannel('A'))
    mirror.save(OUT / 'kart_ayna_160px.png')
    shop.save(OUT / 'kart_dukkan_80px.png')
    return clips


def label(image: Image.Image, title: str, size: int = CELL) -> Image.Image:
    canvas = Image.new('RGBA', (size, size), BG)
    image = image.convert('RGBA').resize((size - 18, size - 18), Image.Resampling.LANCZOS)
    canvas.alpha_composite(image, (9, 18))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle((0, 0, size, 17), fill=(30, 34, 32))
    draw.text((4, 2), title, fill='white', font=pil.font(11))
    return canvas


def sheet(items: list[Image.Image], columns: int, cell_w: int, cell_h: int, dest: Path) -> None:
    rows = (len(items) + columns - 1) // columns
    canvas = Image.new('RGB', (columns * cell_w, rows * cell_h), 'white')
    for index, image in enumerate(items):
        canvas.paste(image.convert('RGB').resize((cell_w, cell_h), Image.Resampling.LANCZOS),
                     ((index % columns) * cell_w, (index // columns) * cell_h))
    canvas.save(dest)


def find_record(records: list[dict], animal: str, key: str) -> dict | None:
    return next((record for record in records if record['animal'] == animal and record['key'] == key), None)


def place_hand(record: dict) -> Image.Image:
    x, y, width = kid_box(record)
    hand = pil.render_part(record['grip']['hand']).resize((width, width), Image.Resampling.LANCZOS)
    placed = Image.new('RGBA', (SIZE, SIZE))
    placed.alpha_composite(hand, (x, y))
    return placed


def contact_measure(record: dict) -> dict[str, int]:
    encounter = record['encounter']
    hand = place_hand(record).getchannel('A')
    metrics = {}
    routes = (encounter['rest'], *encounter['reaction']['frames'])
    for index, route in enumerate(routes):
        frame = Image.new('RGBA', (SIZE, SIZE))
        draw_encounter(frame, encounter, route)
        pet = frame.getchannel('A')
        intersection = ImageChops.multiply(hand, pet)
        pixels = sum(1 for value in intersection.tobytes() if value > 48)
        metrics[route] = pixels
        intentional_release = record['animal'] == 'trex' and index == 2
        if not intentional_release:
            assert pixels > 0, f'{record["animal"]} eli-hayvan alfa kesişimi yok: {route}'
            visible_hand = ImageChops.subtract(hand, pet).point(lambda value: 255 if value > 48 else 0)
            assert visible_hand.getbbox(), f'{record["animal"]} eli hayvan altında kayboluyor: {route}'
    return metrics


def render_old(record: dict, old_pet: Image.Image) -> Image.Image:
    old = record['old']
    frame = Image.new('RGBA', (SIZE, SIZE), BG)
    if old.get('contact'):
        draw_encounter(frame, {'box': [old['contact']['x'], old['contact']['y'], old['contact']['size']]}, old_pet)
    else:
        x, y, width = kid_box({**record, 'kidBox': old['kidBox']})
        child = compose_avatar(old['parts'])
        frame.alpha_composite(child.resize((width, width), Image.Resampling.LANCZOS), (x, y))
        pet = old_pet.copy()
        card_width = round(SIZE * (.34 if record['animal'] in ('trex', 'unicorn') else .33))
        pet.thumbnail((card_width, card_width), Image.Resampling.LANCZOS)
        frame.alpha_composite(pet, (round(SIZE * .81 - pet.width / 2), SIZE - round(SIZE * .065) - pet.height))
    child = compose_avatar(old['parts'])
    if old.get('contact'):
        x, y, width = kid_box({**record, 'kidBox': old['kidBox']})
        frame.alpha_composite(child.resize((width, width), Image.Resampling.LANCZOS), (x, y))
    return panel(frame)


def old_new_sheet(records: list[dict], cards: dict) -> None:
    key = 'variant:skin_wheat:hair_short'
    items = []
    for animal in ANIMALS:
        record = find_record(records, animal, key)
        old_card = baseline(f'public/av/pet/{animal}.webp')
        new_card = pil.load(cards[animal])
        assert record and new_card, f'Eski/yeni karşılaştırma girdisi eksik: {animal}'
        if old_card is None:
            old_scene = Image.new('RGBA', (SIZE, SIZE), BG)
            old_title = f'{animal} · önce çizim yok'
        else:
            old_scene = render_old(record, old_card)
            old_title = f'{animal} · önce'
        items.extend((label(old_scene, old_title), label(render_new(record), f'{animal} · sonra')))
    sheet(items, 2, 240, 240, OUT / 'eski_yeni_yan-yana.png')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    payload = json.loads((OUT / 'katmanlar.json').read_text())
    records, cards = payload['records'], payload['cards']
    assert len(records) == 160, f'Üretim örnek sayısı 160 değil: {len(records)}'
    assert len(payload['expected']['species']) == 5
    contact_counts = {}
    for animal in REACH_ANIMALS:
        records_for_animal = [record for record in records if record['animal'] == animal]
        assert len(records_for_animal) == 32, f'{animal} görünüm sayısı eksik'
        contact_counts[animal] = {}
        for record in records_for_animal:
            for route, count in contact_measure(record).items():
                contact_counts[animal][route] = contact_counts[animal].get(route, 0) + count

    clips = real_card_sheet(payload)
    old_new_sheet(records, cards)
    for animal in ANIMALS:
        def render_checked(record):
            frame = encounter_layers(record)
            verify_head(frame, clips[animal], record)
            return label(panel(frame), record['key'].split(':', 1)[1].removeprefix('clothes_'))

        outfits = [record for record in records if record['animal'] == animal and record['key'].startswith('outfit:')]
        assert len(outfits) == 14
        sheet([render_checked(record) for record in outfits],
              4, CELL, CELL, OUT / f'{animal}_14-kiyafet.png')
        variants = [find_record(records, animal, f'variant:{skin}:{hair}') for skin in SKINS for hair in HAIRS]
        variants += [find_record(records, animal, 'variant:skin_wheat:hair_afro')]
        variants += [find_record(records, animal, f'hat:{hat}') for hat in ('hat_pom_red', 'hat_cap_red')]
        assert all(variants), f'{animal} ten/saç/şapka örneği eksik'
        sheet([render_checked(record) for record in variants],
              4, CELL, CELL, OUT / f'{animal}_ten-sac.png')

        reference = find_record(records, animal, 'variant:skin_wheat:hair_short')
        reaction_items = [label(render_new(reference), 'Başlangıç')]
        if animal == 'lion':
            lion = payload['lionHug']
            pilot = lion['pilotParts']
            roar_parts = pilot['base'] + pilot['reactionDetail'] + pilot['accessory'] + pilot['front']
            reaction = compose_avatar(roar_parts, lion['jawClip'], lion.get('stage'))
            reaction_items.append(label(panel(reaction), 'Kükreme'))
        else:
            reaction = reference['encounter']['reaction']
            reaction_items.extend(label(render_new(reference, route), f'Tepki {index} · {reaction["reply"]}')
                                  for index, route in enumerate(reaction['frames'], start=1))
        sheet(reaction_items, len(reaction_items), CELL, CELL, OUT / f'{animal}_tepki.png')

        current_card = pil.fitted(AV / cards[animal], 80)
        current_card.save(OUT / f'{animal}_kart_80px.png')
        old_card = baseline(f'public/av/pet/{animal}.webp')
        if old_card:
            comparison = Image.new('RGB', (176, 112), 'white')
            draw = ImageDraw.Draw(comparison)
            draw.text((5, 1), 'ÖNCE', fill=(35, 35, 35), font=pil.font(10))
            draw.text((94, 1), 'SONRA', fill=(35, 35, 35), font=pil.font(10))
            comparison.paste(pil.fitted(old_card, 80).convert('RGB'), (3, 16))
            comparison.paste(current_card.convert('RGB'), (93, 16))
            comparison.save(OUT / f'{animal}_kart_eski-yeni.png')

    (OUT / 'temas_olcumu.json').write_text(json.dumps({
        'alpha_overlap_pixels_by_species_and_sample': contact_counts,
        'sample_count_per_species': 32,
        'reaction_frames_included': True,
    }, ensure_ascii=False, indent=2) + '\n')
    print(f'Kontrol tablaları: {OUT}')
    print(f'Örnek: {len(records)} · tür başına kıyafet: 14 · tür başına görünüm: 18')
    print(f'El temas alanı toplam pikseli: {contact_counts}')


if __name__ == '__main__':
    main()

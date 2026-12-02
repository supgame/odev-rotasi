"""Pillow ile üretim Avatar.tsx Part[] sahnelerini denetim tablalarına paketler.

Önce node gelistirme/hayvan_parti/kontrol_parti1_export.mjs, sonra
python gelistirme/hayvan_parti/kontrol_parti1.py çalıştırılır.
İlk komut gerçek üretim Part[] katmanlarını Vite SSR ile
alır. Bu betik canvas dönüşümlerini Pillow'da uygular. Çıktı tarayıcı yakalaması değildir.
"""
from __future__ import annotations

import json
import re
import subprocess
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
AV = ROOT / 'public/av'
OUT = ROOT / 'gelistirme/hayvan_parti/kontrol1'
SIZE = 512
CELL = 180
BG = (232, 238, 230, 255)
SKINS = ['skin_light', 'skin_wheat', 'skin_brown', 'skin_tan', 'skin_dark']
HAIR = ['Kısa saç', 'Uzun saç', 'Başörtüsü']
ANIMALS = ['cat', 'panda', 'capybara']


def load(path: str) -> Image.Image:
    return Image.open(AV / path).convert('RGBA')


def dyed(src: str, mask_path: str, ref: float, color: str) -> Image.Image:
    image = load(src)
    mask = Image.open(AV / mask_path).convert('L')
    lum = image.convert('RGB').convert('L')
    channels = [lum.point([min(255, round(v * int(color[i:i + 2], 16) / max(ref, 1))) for v in range(256)])
                for i in (0, 2, 4)]
    result = Image.merge('RGB', channels).convert('RGBA')
    result.putalpha(image.getchannel('A'))
    return Image.composite(result, image, mask)


def tint_part(image: Image.Image, mask_path: str, ref: float, color: str, metallic: bool = False) -> Image.Image:
    mask = Image.open(AV / mask_path).convert('L') if mask_path else Image.new('L', image.size, 255)
    pixels = image.convert('RGBA')
    rgb = pixels.convert('RGB')
    lum = rgb.convert('L')
    channels = [lum.point([min(255, round(v * int(color[i:i + 2], 16) / max(ref, 1))) for v in range(256)])
                for i in (0, 2, 4)]
    recolored = Image.merge('RGB', channels).convert('RGBA')
    recolored.putalpha(pixels.getchannel('A'))
    result = Image.composite(recolored, pixels, mask)
    if metallic:
        from PIL import ImageChops
        import numpy as np
        arr = np.asarray(result).copy().astype('float32')
        m = np.asarray(mask, dtype='float32') / 255
        yy, xx = np.mgrid[:result.height, :result.width]
        shine = np.maximum(0, 1 - np.abs(xx / max(result.width, 1) + yy / max(result.height, 1) * .45 - .83) * 15) * m * .8
        arr[..., :3] += (np.array([255, 246, 192], dtype='float32') - arr[..., :3]) * shine[..., None]
        result = Image.fromarray(arr.clip(0, 255).astype('uint8'), 'RGBA')
    return result


def path_mask(path: str, scale: float = 1.0) -> Image.Image:
    tokens = re.findall(r'[MmLlHhVvQqCcZz]|[-+]?(?:\d*\.\d+|\d+\.?\d*)', path)
    mask = Image.new('L', (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(mask)
    cursor = (0.0, 0.0)
    start = cursor
    points = []
    command = None
    i = 0

    def pair(index: int) -> tuple[float, float]:
        return float(tokens[index]), float(tokens[index + 1])

    def xy(point: tuple[float, float]) -> tuple[int, int]:
        return round(point[0] * scale), round(point[1] * scale)

    def curve(p0, p1, p2, p3=None):
        output = []
        for j in range(1, 17):
            t = j / 16
            u = 1 - t
            if p3 is None:
                x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0]
                y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]
            else:
                x = u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0]
                y = u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]
            output.append((x, y))
        return output

    while i < len(tokens):
        token = tokens[i]
        if token.isalpha():
            command = token
            i += 1
            if command in 'Zz':
                if len(points) >= 3:
                    draw.polygon([xy(p) for p in points], fill=255)
                points = []
                cursor = start
                continue
        relative = command.islower()
        op = command.upper()
        if op in ('M', 'L'):
            x, y = pair(i)
            i += 2
            target = (cursor[0] + x, cursor[1] + y) if relative else (x, y)
            if op == 'M':
                if len(points) >= 3:
                    draw.polygon([xy(p) for p in points], fill=255)
                points = [target]
                start = target
                command = 'l' if relative else 'L'
            else:
                points.append(target)
            cursor = target
        elif op == 'H':
            x = float(tokens[i]); i += 1
            target = (cursor[0] + x if relative else x, cursor[1])
            points.append(target); cursor = target
        elif op == 'V':
            y = float(tokens[i]); i += 1
            target = (cursor[0], cursor[1] + y if relative else y)
            points.append(target); cursor = target
        elif op == 'Q':
            c1 = pair(i); end = pair(i + 2); i += 4
            if relative:
                c1 = (cursor[0] + c1[0], cursor[1] + c1[1]); end = (cursor[0] + end[0], cursor[1] + end[1])
            points.extend(curve(cursor, c1, end)); cursor = end
        elif op == 'C':
            c1 = pair(i); c2 = pair(i + 2); end = pair(i + 4); i += 6
            if relative:
                c1 = (cursor[0] + c1[0], cursor[1] + c1[1]); c2 = (cursor[0] + c2[0], cursor[1] + c2[1]); end = (cursor[0] + end[0], cursor[1] + end[1])
            points.extend(curve(cursor, c1, c2, end)); cursor = end
        else:
            raise ValueError(f'Unsupported SVG clip command {command}')
    if len(points) >= 3:
        draw.polygon([xy(p) for p in points], fill=255)
    return mask


def render_part(part: dict, jaw_clip: str | None = None, image_override: Image.Image | None = None) -> Image.Image:
    image = image_override.copy() if image_override is not None else load(part['src'])
    if part.get('color'):
        image = tint_part(image, part.get('mask'), part.get('ref', 128), part['color'], part.get('metallic', False))
    for dye in part.get('dyes', []):
        image = tint_part(image, dye['mask'], dye.get('ref', 128), dye['color'], dye.get('metallic', False))
    if part.get('sourceClip'):
        mask = path_mask(part['sourceClip'], 1)
        image.putalpha(ImageChops.multiply(image.getchannel('A'), mask))
    cols = part.get('sourceColumns')
    rows = part.get('sourceRows')
    if cols or rows:
        x0, x1 = cols or (0, image.width)
        y0, y1 = rows or (0, image.height)
        cropped = Image.new('RGBA', image.size)
        cropped.alpha_composite(image.crop((x0, y0, x1, y1)), (x0, y0))
        image = cropped
    width = round(SIZE * part.get('scale', 1))
    height = round(SIZE * part.get('scaleY', part.get('scale', 1)))
    image = image.resize((width, height), Image.Resampling.LANCZOS)
    if part.get('flipX'):
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    x = round((SIZE - width) / 2 + part.get('dx', 0))
    y = round((SIZE - height) / 2 + part.get('dy', 0))
    canvas = Image.new('RGBA', (SIZE, SIZE))
    canvas.alpha_composite(image, (x, y))
    paths = part.get('clip', [])
    if isinstance(paths, str):
        paths = [paths]
    if part.get('clipId') and jaw_clip:
        paths.append(jaw_clip)
    for path in paths:
        mask = path_mask(path, SIZE / 640)
        canvas.putalpha(ImageChops.multiply(canvas.getchannel('A'), mask))
    return canvas


def compose_parts(parts: list[dict], jaw_clip: str | None = None, stage: float | None = None,
                  replacements: dict[str, Image.Image] | None = None) -> Image.Image:
    scene = Image.new('RGBA', (SIZE, SIZE))
    for part in parts:
        scene.alpha_composite(render_part(part, jaw_clip, (replacements or {}).get(part['src'])))
    if stage and stage != 1:
        fitted = scene.resize((round(SIZE * stage), round(SIZE * stage)), Image.Resampling.LANCZOS)
        result = Image.new('RGBA', scene.size)
        result.alpha_composite(fitted, ((SIZE - fitted.width) // 2, SIZE - fitted.height))
        scene = result
    return scene


def font(size: int):
    for path in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
                 '/usr/share/fonts/google-noto/NotoSans-Regular.ttf'):
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def fitted(path: Path | Image.Image, size: int) -> Image.Image:
    image = path.copy().convert('RGBA') if isinstance(path, Image.Image) else Image.open(path).convert('RGBA')
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (size, size), BG)
    canvas.alpha_composite(image, ((size - image.width) // 2, (size - image.height) // 2))
    return canvas


def render_hug(record: dict, companion: dict | None = None) -> Image.Image:
    scene = compose_parts(record['parts'], record.get('jawClip'), record.get('stage'))
    return scene


def baseline_image(path: str) -> Image.Image | None:
    try:
        data = subprocess.check_output(['git', 'show', f'aa45612:{path}'], cwd=ROOT, stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        return None
    return Image.open(BytesIO(data)).convert('RGBA')


def render_side(record: dict, pet_image: str | Image.Image | None, contact_manifest: dict) -> Image.Image:
    kid = compose_parts(record['parts'], record.get('jawClip'), record.get('stage'))
    frame = Image.new('RGBA', (SIZE, SIZE), BG)
    if record.get('mode') == 'v2':
        frame.alpha_composite(kid)
        return clip_avatar_panel(frame)
    kid_box = contact_manifest.get('kidBox', {'x': -.225, 'y': .035, 'size': 1.16}) if record.get('contactSleeve') else {'x': -.225, 'y': .035, 'size': 1.16}
    kid_width = round(SIZE * kid_box['size'])
    kid = kid.resize((kid_width, kid_width), Image.Resampling.LANCZOS)

    contact = record.get('contact')
    contact_image = None
    if contact:
        if record.get('contactSleeve'):
            art = baseline_image('public/av/' + contact['pet']) if record.get('version') == 'old' else load(contact['pet'])
            contact_image = art if art is not None else load(contact['pet'])
        elif record.get('contactParts'):
            replacements = {}
            if record.get('version') == 'old':
                baseline = baseline_image('public/av/' + contact['pet'])
                if baseline:
                    replacements[record['contactParts'][0]['src']] = baseline
            contact_image = compose_parts(record['contactParts'], replacements=replacements)
        elif record.get('grip'):
            layers = [{'src': contact['pet']}]
            if record['grip'].get('sleeve'):
                layers.append(record['grip']['sleeve'])
            if record['grip'].get('hand'):
                layers.append(record['grip']['hand'])
            contact_image = compose_parts(layers)
    if contact_image is not None and record.get('contactSleeve'):
        size = round(SIZE * contact['size'])
        frame.alpha_composite(contact_image.resize((size, size), Image.Resampling.LANCZOS),
                              (round(contact['x'] * SIZE), round(contact['y'] * SIZE)))
    frame.alpha_composite(kid, (round(kid_box['x'] * SIZE), round(kid_box['y'] * SIZE)))
    if contact_image is not None and not record.get('contactSleeve'):
        size = round(SIZE * contact['size'])
        frame.alpha_composite(contact_image.resize((size, size), Image.Resampling.LANCZOS),
                              (round(contact['x'] * SIZE), round(contact['y'] * SIZE)))
    elif pet_image is not None and not contact:
        pet = pet_image.copy() if isinstance(pet_image, Image.Image) else load(pet_image)
        pet_size = round(SIZE * .33)
        pet = pet.resize((pet_size, pet_size), Image.Resampling.LANCZOS)
        frame.alpha_composite(pet, (round((.81 - .33 / 2) * SIZE), round((1 - .065 - .33) * SIZE)))
    return clip_avatar_panel(frame)


def clip_avatar_panel(frame: Image.Image) -> Image.Image:
    from PIL import ImageChops
    width, height = frame.size
    rx, ry = round(width * .26), round(height * .14)
    mask = Image.new('L', frame.size, 255)
    draw = ImageDraw.Draw(mask)
    draw.rectangle((0, height - ry, rx, height), fill=0)
    draw.pieslice((0, height - 2 * ry, 2 * rx, height), 90, 180, fill=255)
    draw.rectangle((width - rx, height - ry, width, height), fill=0)
    draw.pieslice((width - 2 * rx, height - 2 * ry, width, height), 0, 90, fill=255)
    frame.putalpha(ImageChops.multiply(frame.getchannel('A'), mask))
    return frame


def label(image: Image.Image, title: str, subtitle: str = '') -> Image.Image:
    flattened = Image.new('RGBA', image.size, BG)
    flattened.alpha_composite(image.convert('RGBA'))
    image = flattened.convert('RGB')
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, image.width, 16), fill=(30, 34, 32))
    draw.text((4, 2), title, fill='white', font=font(9))
    if subtitle:
        draw.text((5, image.height - 17), subtitle, fill=(35, 35, 35), font=font(10))
    return image


def sheet(items: list[Image.Image], columns: int, cell_w: int, cell_h: int, dest: Path):
    rows = (len(items) + columns - 1) // columns
    canvas = Image.new('RGB', (columns * cell_w, rows * cell_h), 'white')
    for index, image in enumerate(items):
        canvas.paste(image.resize((cell_w, cell_h), Image.Resampling.LANCZOS),
                     ((index % columns) * cell_w, (index // columns) * cell_h))
    canvas.save(dest)


def main():
    manifest = json.loads((AV / 'pose/v2/manifest.json').read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    records = json.loads((OUT / 'katmanlar.json').read_text())
    pet_manifest = json.loads((AV / 'manifest.json').read_text())
    pet_items = {item['id'].removeprefix('pet_'): item for item in pet_manifest['slots']['pet']['items']}
    contact_manifest = json.loads((AV / 'pose/contact/manifest.json').read_text())
    generated = re.compile(r'^(?:katmanlar\.json|dukkan_eski-yeni_5-tur\.png|(?:cat|panda|capybara)_14-kiyafet\.png|(?:cat|panda|capybara)_tshirt_5x3\.png|yanimda_eski-yeni_5-tur\.png|kedi_eski-yeni\.png|(?:chick|rabbit|cat|panda|capybara)_kart_80px\.png|(?:rabbit|cat|panda|capybara)_(?:14-kiyafet|ten-sac)\.png|(?:cat|panda|capybara)_yanimda(?:_[a-z_]+)?\.png)$')
    for path in OUT.iterdir():
        if generated.match(path.name):
            path.unlink()

    by_key = {(r['animal'], r['scene'], r.get('version', ''), r['skin'], r['hair']): r for r in records}
    for animal in ANIMALS:
        animal_records = [record for record in records if record['animal'] == animal]
        hug_records = [record for record in animal_records if record['scene'] == 'hug']
        hug_panels = [label(render_hug(record), f'{animal} · {record["garment"]}', 'buğday ten · kısa saç')
                      for record in hug_records]
        if hug_panels:
            sheet(hug_panels, 4, CELL, CELL, OUT / f'{animal}_14-kiyafet.png')

        for_old_new = []
        for skin in SKINS:
            for hair in ['hair_short', 'hair_straight_long', 'hair_headscarf']:
                old_side = by_key.get((animal, 'side', 'old', skin, hair))
                new_hug = by_key.get((animal, 'hug-variant', '', skin, hair))
                item = pet_items.get(animal)
                old_asset = baseline_image(f'public/av/pet/{animal}.webp')
                if animal == 'cat':
                    old_asset = baseline_image('public/av/pose/cat-cradle.webp')
                if animal == 'cat':
                    old_cradle = baseline_image('public/av/pose/cat-cradle.webp')
                    old_image = fitted(old_cradle, SIZE) if old_cradle else Image.new('RGBA', (SIZE, SIZE), BG)
                else:
                    old_image = render_side(old_side, old_asset, contact_manifest) if old_side else Image.new('RGBA', (SIZE, SIZE), BG)
                new_image = render_hug(new_hug) if new_hug else Image.new('RGBA', (SIZE, SIZE), BG)
                pair = Image.new('RGB', (CELL * 2, CELL), BG)
                old_label = 'ÖNCE · kapibara henüz yok' if animal == 'capybara' else f'ÖNCE · {animal}'
                pair.paste(label(old_image, old_label, f'{skin} · {hair}').resize((CELL, CELL), Image.Resampling.LANCZOS), (0, 0))
                pair.paste(label(new_image, f'SONRA · {animal}', f'{skin} · {hair} · kucak').resize((CELL, CELL), Image.Resampling.LANCZOS), (CELL, 0))
                for_old_new.append(pair)
        if for_old_new:
            sheet(for_old_new, 3, CELL * 2, CELL, OUT / f'{animal}_tshirt_5x3.png')

    # Yanımda önce/sonra: sceneParts hem temas kolunu hem v2 avuç sahnesini verir.
    side_pairs = []
    for animal in ('chick', 'rabbit', 'cat', 'panda', 'capybara'):
        item = pet_items.get(animal)
        new_asset = item.get('image') if item else None
        old_asset = baseline_image(f'public/av/pet/{animal}.webp')
        old_record = by_key.get((animal, 'side', 'old', 'skin_wheat', 'hair_short'))
        new_record = by_key.get((animal, 'side', 'new', 'skin_wheat', 'hair_short'))
        if new_record and animal in ('chick', 'cat', 'rabbit'):
            old_record = {**new_record, 'version': 'old'}
        old_scene = render_side(old_record, old_asset, contact_manifest) if old_record else Image.new('RGBA', (SIZE, SIZE), BG)
        new_scene = render_side(new_record, new_asset, contact_manifest) if new_record else Image.new('RGBA', (SIZE, SIZE), BG)
        if animal == 'capybara' and old_asset is None:
            old_scene = Image.new('RGBA', (SIZE, SIZE), BG)
        pair = Image.new('RGB', (CELL * 2, CELL), BG)
        old_title = 'ÖNCE' if old_asset is not None or old_record and old_record.get('contact') else 'ÖNCE · tür yok'
        pair.paste(label(old_scene, f'{old_title} · {animal}').resize((CELL, CELL), Image.Resampling.LANCZOS), (0, 0))
        pair.paste(label(new_scene, f'SONRA · {animal}').resize((CELL, CELL), Image.Resampling.LANCZOS), (CELL, 0))
        side_pairs.append(pair)
    sheet(side_pairs, 1, CELL * 2, CELL, OUT / 'yanimda_eski-yeni_5-tur.png')

    # Kart önizlemesi tam 80 × 80 px.
    card_pairs = []
    for animal in ('chick', 'rabbit', *ANIMALS):
        item = pet_items.get(animal)
        if not item or not item.get('image'):
            continue
        image = fitted(AV / item['image'], 80)
        image.save(OUT / f'{animal}_kart_80px.png')
        old_image = baseline_image(f'public/av/pet/{animal}.webp')
        card = Image.new('RGB', (176, 112), 'white')
        draw = ImageDraw.Draw(card)
        draw.text((5, 1), 'ÖNCE', fill=(35, 35, 35), font=font(10))
        draw.text((94, 1), 'SONRA', fill=(35, 35, 35), font=font(10))
        if old_image:
            card.paste(fitted(old_image, 80).convert('RGB'), (3, 16))
        else:
            draw.text((8, 47), 'yeni tür', fill=(60, 60, 60), font=font(10))
        card.paste(image.convert('RGB'), (93, 16))
        draw.text((5, 98), animal, fill=(30, 30, 30), font=font(10))
        card_pairs.append(card)
    sheet(card_pairs, 1, 176, 112, OUT / 'dukkan_eski-yeni_5-tur.png')

    old_path = baseline_image('public/av/pose/cat-cradle.webp')
    new_cat = next((record for record in records if record['animal'] == 'cat' and record['scene'] == 'hug' and record['garment'] == 'tshirt'), None)
    if old_path and new_cat:
        sheet([label(old_path, 'Kedi · eski kucak'),
               label(load('pose/cat-cradle.webp'), 'Kedi · uyarlanan eski katman'),
               label(render_hug(new_cat), 'Kedi · yeni kucak')], 3, CELL, CELL, OUT / 'kedi_eski-yeni.png')

    (OUT / 'katmanlar.json').unlink(missing_ok=True)
    print(f'Kontrol tablaları: {OUT}')


if __name__ == '__main__':
    main()

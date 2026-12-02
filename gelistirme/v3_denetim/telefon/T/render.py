"""Browserless contact-pose proof renderer for the T audit."""
from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageFont
from PIL import ImageChops

ROOT = Path(__file__).resolve().parents[4]
OUT = Path(__file__).resolve().parent
AV = ROOT / 'public/av'
MANIFEST = json.loads((AV / 'manifest.json').read_text())
PET_NAMES = ['cat', 'dog', 'rabbit']
CELL = 304
BG = (231, 237, 230, 255)
SKIN = 'd7a37b'
CCOLOR = '929598'
KID_LEFT = -0.225
KID_TOP = 0.035
KID_SCALE = 1.16


def load(path):
    return Image.open(AV / path).convert('RGBA')


def tint(src, mask_path, ref, color):
    im = load(src)
    mask = Image.open(AV / mask_path).convert('L') if mask_path else Image.new('L', im.size, 255)
    lum = im.convert('RGB').convert('L')
    # Match render.ts luminance-based dyeing while retaining source shading.
    channels = [lum.point([min(255, round(v * i / max(float(ref), 1))) for i in range(256)])
                for v in bytes.fromhex(color)]
    dyed = Image.merge('RGB', channels).convert('RGBA')
    dyed.putalpha(im.getchannel('A'))
    original = im.copy()
    return Image.composite(dyed, original, mask)


def clothing_items():
    return MANIFEST['slots']['clothes']['items']


def over(dst, src, xy=(0, 0)):
    dst.alpha_composite(src, xy)


def clip_avatar_panel(frame):
    # .av-clip has square top corners and 26% × 14% rounded lower corners.
    width, height = frame.size
    rx, ry = round(width * .26), round(height * .14)
    mask = Image.new('L', frame.size, 255)
    draw = ImageDraw.Draw(mask)
    draw.rectangle((0, height - ry, rx, height), fill=0)
    draw.pieslice((0, height - 2 * ry, 2 * rx, height), 90, 180, fill=255)
    draw.rectangle((width - rx, height - ry, width, height), fill=0)
    draw.pieslice((width - 2 * rx, height - 2 * ry, width, height), 0, 90, fill=255)
    clipped = frame.copy()
    clipped.putalpha(ImageChops.multiply(clipped.getchannel('A'), mask))
    flattened = Image.new('RGBA', frame.size, BG)
    over(flattened, clipped)
    return flattened


def base_child(item, hair_id='hair_short'):
    kid = Image.new('RGBA', (512, 512))
    hair, hair_color = hair_art(hair_id)
    over(kid, tint(hair['layers']['fill'], hair['mask']['fill'], hair['ref']['fill'], hair_color))
    base = tint('base/base.webp', 'base/base_mask.webp', 163, SKIN)
    over(kid, base)
    if item.get('mask'):
        garment = tint(item['layer'], item['mask'], item['ref'], CCOLOR)
    else:
        garment = load(item['layer'])
    over(kid, garment)
    over(kid, tint(hair['layers']['front'], hair['mask']['front'], hair['ref']['front'], hair_color))
    return kid


def hair_art(hair_id):
    hair = next(it for it in MANIFEST['slots']['hair']['items'] if it['id'] == hair_id)
    hair_color = next(it['color'] for it in MANIFEST['slots']['hcolor']['items'] if it['id'] == 'hcolor_dark_brown')
    return hair, hair_color


def contact_art(pet_id, item):
    name = {'cat': 'cat', 'dog': 'dog', 'rabbit': 'rabbit'}[pet_id]
    path = AV / 'pose/hero'
    placement = json.loads((AV / 'pose/hero/placement.json').read_text())[f'{pet_id}-side']
    layers = [Image.open(path / f'{name}-side-pet.webp').convert('RGBA')]
    layers.append(tint(f'pose/hero/{name}-side-sleeve.webp', None, placement['sleeveRef'], sleeve_color(item)))
    layers.append(tint(f'pose/hero/{name}-side-hand.webp', None, placement['skinRef'], SKIN))
    scene = Image.new('RGBA', (512, 512))
    for layer in layers:
        over(scene, layer)
    return scene


def sleeve_color(item):
    if item.get('mask'):
        return CCOLOR
    colors = {
        'clothes/knight.webp': '98949f', 'clothes/dinosaur.webp': '567f42',
        'clothes/astronaut.webp': 'd9dbe0', 'clothes/doctor.webp': 'dddbe9',
        'clothes/overalls.webp': 'e0a139', 'clothes/striped_tee.webp': 'e9e2c8',
    }
    return colors.get(item['layer'], '665565')


def render_before(item, pet_id, hair_id='hair_short'):
    frame = Image.new('RGBA', (512, 512), BG)
    # Framed avatar's pet mode places the 512 px child at scale 1.16 and y=.035.
    kid_size = round(512 * KID_SCALE)
    kid = base_child(item, hair_id).resize((kid_size, kid_size), Image.Resampling.LANCZOS)
    over(frame, kid, (round(KID_LEFT * 512), round(KID_TOP * 512)))
    art = contact_art(pet_id, item).resize((220, 220), Image.Resampling.LANCZOS)
    over(frame, art, (276, 276))
    frame = clip_avatar_panel(frame)
    return frame.convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS)


def clipped_base(hair_id):
    base = tint('base/base.webp', 'base/base_mask.webp', 163, SKIN)
    clip = Image.new('L', (512, 512), 0)
    ImageDraw.Draw(clip).polygon([(0, 0), (512, 0), (512, 345), (342, 345), (342, 512), (0, 512)], fill=255)
    alpha = ImageChops.multiply(base.getchannel('A'), clip)
    base.putalpha(alpha)
    hair, hair_color = hair_art(hair_id)
    return base, tint(hair['layers']['fill'], hair['mask']['fill'], hair['ref']['fill'], hair_color), hair, hair_color


def posed_torso(item, contract):
    src = item['layer']
    entry = contract['garments'][src]
    if item.get('mask'):
        return tint(entry['torso'], item['mask'], item['ref'], CCOLOR)
    return load(entry['torso'])


def posed_contact_scene(item, pet_id, contract, hair_id='hair_short'):
    entry = contract['garments'][item['layer']]
    pose_key = f'pose/hero/{pet_id}-side-pet.webp'
    arm = entry['animals'][pose_key]
    frame = Image.new('RGBA', (512, 512), BG)
    placement = json.loads((AV / 'pose/hero/placement.json').read_text())[f'{pet_id}-side']
    # The revised scene puts the animal behind the child's shoulder and arm.
    pet = load(pose_key)
    pet = pet.resize((220, 220), Image.Resampling.LANCZOS)
    over(frame, pet, (round((placement['x'] + contract['xShift']) * 512), round(placement['y'] * 512)))
    kid = Image.new('RGBA', (512, 512))
    base, hair_fill, hair, hair_color = clipped_base(hair_id)
    over(kid, hair_fill)
    over(kid, base)
    over(kid, posed_torso(item, contract))
    sleeve = arm['sleeve']
    if item.get('mask') and arm.get('mask'):
        sleeve_im = tint(sleeve, arm['mask'], item['ref'], CCOLOR)
    else:
        sleeve_im = load(sleeve)
    over(kid, sleeve_im)
    length = 'short' if item['layer'] in contract['short'] else 'long'
    hand_path = f'pose/contact/{pet_id}-{length}-hand.webp'
    hand = tint(hand_path, None, placement['skinRef'], SKIN)
    # Map the hand from the former contact box into the child's 1.16× scene.
    kid_box = contract['kidBox']
    kid_scale = kid_box['size']
    x = placement['x'] + contract['xShift']
    hand_scale = placement['size'] / kid_scale
    hand_dx = 512 * ((x + placement['size'] / 2 - kid_box['x']) / kid_scale - .5)
    hand_dy = 512 * ((placement['y'] + placement['size'] / 2 - kid_box['y']) / kid_scale - .5)
    hand_size = round(512 * hand_scale)
    hand_x = round((512 - hand_size) / 2 + hand_dx)
    hand_y = round((512 - hand_size) / 2 + hand_dy)
    over(kid, hand.resize((hand_size, hand_size), Image.Resampling.LANCZOS), (hand_x, hand_y))
    over(kid, tint(hair['layers']['front'], hair['mask']['front'], hair['ref']['front'], hair_color))
    kid_size = round(512 * kid_box['size'])
    over(frame, kid.resize((kid_size, kid_size), Image.Resampling.LANCZOS),
         (round(kid_box['x'] * 512), round(kid_box['y'] * 512)))
    frame = clip_avatar_panel(frame)
    return label_cell(frame.convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS), '')


def label_cell(im, label):
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, CELL, 24), fill=(20, 26, 29))
    font = ImageFont.truetype('/usr/share/fonts/google-noto/NotoSans-Regular.ttf', 12)
    d.text((5, 4), label, fill=(255, 255, 255), font=font)
    return im


def main():
    (OUT / 'once').mkdir(parents=True, exist_ok=True)
    (OUT / 'sonra').mkdir(parents=True, exist_ok=True)
    items = clothing_items()
    before = []
    after = []
    contract_path = AV / 'pose/contact/manifest.json'
    contract = json.loads(contract_path.read_text())
    for item in items:
        garment_id = item['id'].removeprefix('clothes_')
        before_row, after_row = [], []
        for pet_id in PET_NAMES:
            stem = f'{pet_id}_{garment_id}.png'
            old = label_cell(render_before(item, pet_id, 'hair_short'), f"ONCE  {pet_id}  {item['name']}")
            old.save(OUT / 'once' / stem)
            before_row.append(old)
            new = posed_contact_scene(item, pet_id, contract, 'hair_short')
            new = label_cell(new, f"SONRA  {pet_id}  {item['name']}")
            new.save(OUT / 'sonra' / stem)
            after_row.append(new)
        before.append(before_row)
        after.append(after_row)
    cols = len(PET_NAMES) * 2
    sheet = Image.new('RGB', (cols * CELL, len(items) * CELL), 'white')
    for r, row in enumerate(before):
        for c, im in enumerate(row):
            sheet.paste(im, (c * CELL, r * CELL))
    for r, row in enumerate(after):
        for c, im in enumerate(row):
            sheet.paste(im, ((c + len(PET_NAMES)) * CELL, r * CELL))
    sheet.save(OUT / 'tabaka.png')
    if contract:
        examples = []
        by_layer = {item['layer']: item for item in items}
        for garment, pet_id in [('winter_coat', 'cat'), ('tracksuit', 'dog'), ('striped_tee', 'rabbit')]:
            item = by_layer[f'clothes/{garment}.webp']
            before_example = label_cell(render_before(item, pet_id, 'hair_wavy_long'), f"ONCE  {pet_id}  {item['name']}  Uzun dalgalı")
            after_example = label_cell(posed_contact_scene(item, pet_id, contract, 'hair_wavy_long'), f"SONRA  {pet_id}  {item['name']}  Uzun dalgalı")
            examples.extend([before_example, after_example])
        long_sheet = Image.new('RGB', (CELL * 2, CELL * 3), 'white')
        for i, im in enumerate(examples):
            long_sheet.paste(im, ((i % 2) * CELL, (i // 2) * CELL))
        long_sheet.save(OUT / 'sac_tabaka.png')
    print(f"before={len(items) * len(PET_NAMES)} after={len(after) * len(PET_NAMES)} cell={CELL}px sheet={sheet.size}")


if __name__ == '__main__':
    main()

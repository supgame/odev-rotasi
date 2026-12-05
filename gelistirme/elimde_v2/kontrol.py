"""Build offline review sheets from the registered Elimde avatar layers.

The Vite SSR export uses the same ``sceneParts`` output as the application.
Pillow then applies the production layer transforms and the card crop without
starting a browser.
"""
from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
AV = ROOT / 'public/av'
OUT = ROOT / 'gelistirme/elimde_v2/kontrol'
POLISH = ROOT / 'gelistirme/polish'
SIZE = 512
CELL = 300
BG = (232, 238, 230, 255)
ITEMS = ('football', 'book', 'toycar', 'flower', 'kite')
pil_spec = importlib.util.spec_from_file_location(
    'held_pillow', ROOT / 'gelistirme/hayvan_parti/kontrol_parti1.py')
pil = importlib.util.module_from_spec(pil_spec)
assert pil_spec.loader
pil_spec.loader.exec_module(pil)
party_spec = importlib.util.spec_from_file_location(
    'held_party', ROOT / 'gelistirme/hayvan_parti/kontrol_parti3.py')
sys.path.insert(0, str(ROOT / 'gelistirme/hayvan_parti'))
party = importlib.util.module_from_spec(party_spec)
assert party_spec.loader
party_spec.loader.exec_module(party)


def export_layers(path: Path) -> None:
    """Export outfit, skin/hair, animal, and old-commit scenes through Vite SSR."""
    source = r'''
import { createServer } from 'vite'
import { writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const root = process.cwd()
const server = await createServer({configFile:false,configLoader:'runner',root,appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
try {
 const [{sceneParts},{ITEMS,ACTIVE_PETS},{BG}] = await Promise.all([
  server.ssrLoadModule('/src/avatar/Avatar.tsx'),
  server.ssrLoadModule('/src/avatar/catalog.ts'),
  server.ssrLoadModule('/src/avatar/bg.ts')])
 const held = JSON.parse(await readFile(resolve(root,'public/av/held/art.json'),'utf8'))
 const clothes = ITEMS.filter(x=>x.slot==='clothes')
 const skins = ITEMS.filter(x=>x.slot==='skin')
 const hairs = ITEMS.filter(x=>x.slot==='hair')
 const base={hcolor:'hcolor_dark_brown',ccolor:'ccolor_gray',fshape:'fshape_oval',ears:'ears_small',eyes:'eyes_brown',face:'face_smile',brow:'brow_expression',nose:'nose_original',cheek:'cheek_none'}
 const records=[]
 const add=(animal, kind, key, eq, showPet=false)=>{
  const s=sceneParts(animal,eq,`held-review-${animal}-${key}`,null,showPet)
  records.push({animal,kind,key,...s,petSrc:s.heldPet ? s.heldPet.src.replace(/^\/?av\//,'') : undefined})
 }
 for (const item of Object.keys(held)) {
  for (const garment of clothes) add('dog',item,'outfit:'+garment.id,{...base,held:'held_'+item,clothes:garment.id,skin:'skin_wheat',hair:'hair_short'})
  for (const skin of ['skin_light','skin_wheat','skin_brown','skin_tan','skin_dark'])
   for (const hair of ['hair_straight_long','hair_braids','hair_headscarf'])
    add('dog',item,`variant:${skin}:${hair}`,{...base,held:'held_'+item,clothes:'clothes_tshirt',skin,hair})
  for (const garment of clothes) for (const skin of skins) for (const hair of hairs) {
   const eq={...base,held:'held_'+item,clothes:garment.id,skin:skin.id,hair:hair.id,pet:'pet_dog'}
   for (const pet of [false,true]) {
    const scene=sceneParts('dog',eq,'held-matrix',null,pet)
    assert.equal(scene.heldKind,item)
    assert.equal(scene.mode,'elimde')
    assert(scene.heldPose && scene.heldObject && scene.heldKid.length, JSON.stringify(eq))
   }
  }
 }
 for (const pet of [false,true]) {
  const frame=pet?'kemer':'daire'
  for (const hair of hairs)
   add('dog','kite',`hair:${frame}:${hair.id}`,{...base,held:'held_kite',clothes:'clothes_tshirt',skin:'skin_tan',hair:hair.id},pet)
  for (const [key,item,clothes,hair,skin] of [
   ['Uçurtma','kite','tshirt','short','wheat'],
   ['Uçurtma · Afro','kite','hoodie','afro','brown'],
   ['Uçurtma · Uzun saç','kite','raincoat','curly_long','tan'],
   ['Tahta araba','toycar','overalls','bob','light'],
   ['Kapüşonlu','toycar','hoodie','short','dark'],
  ]) add('dog',item,`polish:${frame}:${key}`,{...base,held:'held_'+item,clothes:'clothes_'+clothes,skin:'skin_'+skin,hair:'hair_'+hair},pet)
 }
 for (const animal of ACTIVE_PETS)
  add(animal,'football','pet:'+animal,{...base,pet:'pet_'+animal,held:'held_football',clothes:'clothes_tshirt',skin:'skin_wheat',hair:'hair_short'},true)
 await writeFile(process.argv[2],JSON.stringify({records,background:BG.none,held,clothes:clothes.map(x=>({id:x.id,name:x.name}))}))
 console.log(`SSR: ${Object.keys(held).length * clothes.length * skins.length * hairs.length * 2} eşya × kıyafet × ten × saç × çerçeve sahnesi`)
} finally { await server.close() }
'''
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', dir=OUT, delete=False) as handle:
        handle.write(source)
        script = Path(handle.name)
    try:
        subprocess.run(['node', str(script), str(path)], cwd=ROOT, check=True)
    finally:
        script.unlink(missing_ok=True)


def export_baseline(path: Path, background: Image.Image) -> list[Image.Image]:
    """Render five old held scenes from the exact baseline commit in a temp tree."""
    with tempfile.TemporaryDirectory(prefix='elimde-baseline-') as temporary:
        temp = Path(temporary)
        with tempfile.TemporaryFile() as archive:
            subprocess.run(['git', 'archive', '1e68c51', 'src', 'package.json', 'public/av'],
                           cwd=ROOT, stdout=archive, check=True)
            archive.seek(0)
            import tarfile
            with tarfile.open(fileobj=archive) as bundle:
                bundle.extractall(temp, filter='data')
        (temp / 'node_modules').symlink_to(ROOT / 'node_modules', target_is_directory=True)
        source = r'''
import {createServer} from 'vite'
import {writeFile} from 'node:fs/promises'
const root=process.cwd()
const server=await createServer({configFile:false,configLoader:'runner',root,appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
try {
 const [{sceneParts}]=await Promise.all([server.ssrLoadModule('/src/avatar/Avatar.tsx')])
 const base={hcolor:'hcolor_dark_brown',ccolor:'ccolor_gray',fshape:'fshape_oval',ears:'ears_small',eyes:'eyes_brown',face:'face_smile',brow:'brow_expression',nose:'nose_original',cheek:'cheek_none',clothes:'clothes_tshirt',skin:'skin_wheat',hair:'hair_short'}
 const records=['football','book','toycar','flower','kite'].map(kind=>({kind,...sceneParts('dog',{...base,held:'held_'+kind},'held-baseline-'+kind,null,false)}))
 await writeFile(process.argv[2],JSON.stringify({records}))
} finally {await server.close()}
'''
        script = temp / 'baseline.mjs'
        script.write_text(source)
        subprocess.run(['node', str(script), str(path)], cwd=temp, check=True)
        records = json.loads(path.read_text())['records']
        previous_av = pil.AV
        try:
            pil.AV = temp / 'public/av'
            return [compose_old(record, background) for record in records]
        finally:
            pil.AV = previous_av


def kite_line(art: dict) -> Image.Image:
    overlay = Image.new('RGBA', (SIZE, SIZE))
    line = art.get('string')
    if line:
        points = []
        for step in range(65):
            t = step / 64
            points.append(tuple(round(SIZE * ((1 - t)**2 * start + 2 * (1 - t) * t * control + t**2 * end))
                                for start, control, end in zip(line['from'], line['control'], line['to'])))
        ImageDraw.Draw(overlay).line(points, fill=(84, 54, 38, 255), width=2)
    return overlay


def compose_held(record: dict, held: dict, background: Image.Image) -> Image.Image:
    """Compose the kid, held object, front fingers, and companion layers."""
    frame = Image.new('RGBA', (SIZE, SIZE))
    if record.get('encounter'):
        party.draw_encounter(frame, record['encounter'])
    kid_parts = record.get('heldKid') or record.get('kid', [])
    kid = pil.compose_parts(kid_parts, record.get('jawClip'), record.get('stage'))
    box = record.get('kidBox') or {'x': 0, 'y': 0, 'size': 1}
    extent = round(float(box['size']) * SIZE)
    kid = kid.resize((extent, extent), Image.Resampling.LANCZOS)
    frame.alpha_composite(kid, (round(float(box['x']) * SIZE), round(float(box['y']) * SIZE)))
    pet = record.get('heldPet')
    if pet and record.get('petSrc'):
        original = pil.load(record['petSrc'])
        width = round(float(pet['width']) * SIZE)
        height = round(width * original.height / original.width)
        animal = original.resize((width, height), Image.Resampling.LANCZOS)
        if pet.get('flipX'):
            animal = animal.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        frame.alpha_composite(animal, (round(float(pet['left']) * SIZE),
                                       round((1 - float(pet['bottom'])) * SIZE) - height))
    art = record.get('heldObject') or held[record['kind']]
    overlay = kite_line(art)
    fixed = art.get('fixed')
    if fixed:
        overlay.alpha_composite(pil.load(fixed))
    if art.get('item'):
        overlay.alpha_composite(pil.load(art['item']))
    front = (record.get('heldPose') or {}).get('front')
    if front:
        overlay.alpha_composite(pil.compose_parts([front]))
    overlay = overlay.resize((extent, extent), Image.Resampling.LANCZOS)
    frame.alpha_composite(overlay, (round(float(box['x']) * SIZE), round(float(box['y']) * SIZE)))
    result = background.copy()
    clip = scene_clip(bool(pet))
    if pet and record['kind'] != 'football':
        clip = ImageChops.multiply(clip, party.rounded_mask('0 2% 1%', '0 0 22% 22% / 0 0 15% 15%'))
    result.alpha_composite(party.apply_mask(frame, clip))
    return result


def compose_old(record: dict, background: Image.Image) -> Image.Image:
    """Reproduce the pre-redraw child, item, sleeve, and hand stack."""
    frame = Image.new('RGBA', (SIZE, SIZE))
    kid = pil.compose_parts(record['kid'])
    box = record.get('kidBox') or {'x': 0, 'y': 0, 'size': 1}
    extent = round(float(box['size']) * SIZE)
    kid = kid.resize((extent, extent), Image.Resampling.LANCZOS)
    frame.alpha_composite(kid, (round(float(box['x']) * SIZE), round(float(box['y']) * SIZE)))
    art = record['held']
    x, y, width = round((art['x'] + 0.11) * SIZE), round(art['y'] * SIZE), round(art['size'] * SIZE)
    if art.get('fixed'):
        fixed = pil.load(art['fixed']).resize((width, width), Image.Resampling.LANCZOS)
        frame.alpha_composite(fixed, (x, y))
    item = pil.load(art['item']).resize((width, width), Image.Resampling.LANCZOS)
    frame.alpha_composite(item, (x, y))
    grip_parts = record.get('grip') or {}
    grip = pil.compose_parts([part for part in (grip_parts.get('sleeve'), grip_parts.get('hand')) if part])
    grip = grip.resize((width, width), Image.Resampling.LANCZOS)
    frame.alpha_composite(grip, (x, y))
    result = background.copy()
    result.alpha_composite(party.apply_mask(frame, scene_clip(False)))
    return result


def scene_clip(with_pet: bool) -> Image.Image:
    """Match the solo ellipse mask or with-pet lower rounded crop in CSS."""
    if with_pet:
        return party.rounded_mask('0%', '0 0 26% 26% / 0 0 14% 14%')
    scale = 4
    high = Image.new('L', (SIZE * scale, SIZE * scale))
    draw = ImageDraw.Draw(high)
    draw.ellipse((SIZE * scale * .01, SIZE * scale * -.08,
                  SIZE * scale * .99, SIZE * scale * 1.0), fill=255)
    radial = high.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    linear = Image.new('L', (SIZE, SIZE))
    ImageDraw.Draw(linear).rectangle((0, 0, SIZE, round(SIZE * .58)), fill=255)
    combined = ImageChops.lighter(radial, linear)
    rounded = party.rounded_mask('0%', '0 0 26% 26% / 0 0 14% 14%')
    return ImageChops.multiply(combined, rounded)


def sheet(records: list[dict], held: dict, background: Image.Image, title: str,
          columns: int = 4) -> Image.Image:
    rows = (len(records) + columns - 1) // columns
    output = Image.new('RGB', (columns * CELL, rows * CELL), 'white')
    for index, record in enumerate(records):
        image = compose_held(record, held, background).convert('RGB').resize(
            (CELL, CELL), Image.Resampling.LANCZOS)
        draw = ImageDraw.Draw(image)
        draw.rectangle((0, 0, CELL, 22), fill=(30, 34, 32))
        draw.text((6, 4), f"{title} · {record['key']}", fill='white')
        output.paste(image, (index % columns * CELL, index // columns * CELL))
    return output


def frame_mask(with_pet: bool, kite: bool, border: float = 0) -> Image.Image:
    if with_pet:
        return party.rounded_mask('1% 2% 1%' if kite else '15% 2% 1%',
                                  '46% 46% 22% 22% / 36% 36% 18% 18%', border)
    return party.rounded_mask('0%', '50% / 50%', border)


def verify_kite(records: list[dict], art: dict) -> None:
    """Check the string/reel joins, animated sail clearance, and each hair silhouette."""
    sail = pil.load(art['item'])
    reel = pil.load(art['fixed'])
    line = kite_line(art)
    pivot = tuple(value * SIZE for value in art['pivot'])
    def solid(image: Image.Image) -> Image.Image:
        return image.getchannel('A').point(lambda alpha: 255 if alpha > 20 else 0)

    start, end = (tuple(round(value * SIZE) for value in art['string'][point]) for point in ('from', 'to'))
    assert solid(reel).getpixel(start) and solid(sail).getpixel(end), 'Uçurtma ipinin bağlantısı açıkta.'

    def placed(image: Image.Image, box: dict) -> Image.Image:
        extent = round(box['size'] * image.width)
        rendered = Image.new('RGBA', (SIZE, SIZE))
        rendered.alpha_composite(image.resize((extent, extent), Image.Resampling.LANCZOS),
                                 tuple(round(box[axis] * SIZE) for axis in ('x', 'y')))
        return solid(rendered)

    # Extend the work canvas before rotating the sail around its attachment.
    # CSS rotates the full image and can move pixels beyond the sprite bounds.
    tail_top = 210
    for with_pet in (False, True):
        samples = [r for r in records if r['key'].startswith(
            'hair:kemer:' if with_pet else 'hair:daire:')]
        box = samples[0]['kidBox']
        safe = frame_mask(with_pet, True, 8)
        assert not ImageChops.subtract(placed(line, box), safe).getbbox(), 'İp çerçeveye taşıyor.'
        assert not ImageChops.subtract(placed(reel, box), safe).getbbox(), 'Makara çerçeveye taşıyor.'
        hair = Image.new('L', (SIZE, SIZE))
        for record in samples:
            parts = [part for part in record['heldKid'] if part['src'].startswith('hair/')]
            hair = ImageChops.lighter(hair, placed(pil.compose_parts(parts), box))
        for angle, scale in ((0, 1), (6, 1), (3, 1.0125), (0, 1.025)):
            # The SVG string ends at the CSS transform origin.
            for tail_only in (False, True):
                sprite = sail.copy()
                if tail_only:
                    sprite.paste((0, 0, 0, 0), (0, 0, SIZE, tail_top))
                sprite = sprite.transform((SIZE + 32, SIZE + 32), Image.Transform.AFFINE,
                                          (1 / scale, 0, pivot[0] * (1 - 1 / scale),
                                           0, 1 / scale, pivot[1] * (1 - 1 / scale)),
                                          Image.Resampling.BICUBIC)
                sprite = sprite.rotate(angle, Image.Resampling.BICUBIC, center=pivot)
                pixels = placed(sprite, box)
                assert not ImageChops.subtract(pixels, safe).getbbox(), f'Uçurtma kenara taşıyor: {with_pet}, {angle}'
                if tail_only:
                    assert not ImageChops.multiply(pixels, hair).getbbox(), f'Kuyruk saça biniyor: {with_pet}, {angle}'


def polish_sheets(records: list[dict], held: dict) -> None:
    POLISH.mkdir(exist_ok=True)
    polish = [r for r in records if r['key'].startswith('polish:')]
    for size in (160, 240):
        font = pil.font(13 if size == 160 else 15)
        output = Image.new('RGB', (2 * size, (size + 26) * (len(polish) // 2)), '#fcf8f0')
        for index, record in enumerate(polish):
            _, shape, label = record['key'].split(':')
            with_pet = shape == 'kemer'
            outer = frame_mask(with_pet, record['kind'] == 'kite')
            inner = frame_mask(with_pet, record['kind'] == 'kite', (1 if with_pet else 3) * SIZE / size)
            background = Image.new('RGBA', (SIZE, SIZE), '#fcf8f0')
            background.paste('#d7d5cd' if with_pet else 'white', mask=outer)
            background.paste(BG, mask=inner)
            scene = compose_held(record, held, background).resize((size, size), Image.Resampling.LANCZOS)
            column, row = divmod(index, len(polish) // 2)
            x, y = column * size, row * (size + 26)
            output.paste(scene, (x, y + 26))
            ImageDraw.Draw(output).text((x + 8, y + 4), label, font=font, fill='#302621')
        output.save(POLISH / f'kemer-daire_{size}px.png')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    payload_path = OUT / 'katmanlar.json'
    export_layers(payload_path)
    payload = json.loads(payload_path.read_text())
    background = Image.new('RGBA', (SIZE, SIZE), BG)
    records = payload['records']
    held = payload['held']
    verify_kite(records, held['kite'])
    polish_sheets(records, held)
    for kind in ITEMS:
        group = [r for r in records if r['kind'] == kind and r['key'].startswith('outfit:')]
        sheet(group, held, background, kind).save(OUT / f'{kind}_14-kiyafet.png')
        group = [r for r in records if r['kind'] == kind and r['key'].startswith('variant:')]
        sheet(group, held, background, kind, columns=5).save(OUT / f'{kind}_ten-sac.png')
    baseline_path = OUT / 'baseline.json'
    old_images = export_baseline(baseline_path, background)
    before_after = Image.new('RGB', (CELL * 2, CELL * len(ITEMS)), 'white')
    current_by_kind = {kind: next(r for r in records if r['kind'] == kind and
                                  r['key'] == 'outfit:clothes_tshirt') for kind in ITEMS}
    for index, kind in enumerate(ITEMS):
        before = old_images[index].convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS)
        after = compose_held(current_by_kind[kind], held, background).convert('RGB').resize(
            (CELL, CELL), Image.Resampling.LANCZOS)
        for column, (version, label) in enumerate(((before, '1e68c51'), (after, 'yeni'))):
            x = column * CELL
            draw = ImageDraw.Draw(version)
            draw.rectangle((0, 0, CELL, 22), fill=(30, 34, 32))
            draw.text((6, 4), f'{kind} · {label}', fill='white')
            before_after.paste(version, (x, index * CELL))
    before_after.save(OUT / 'hepsi_eski-yeni.png')
    phone_size = 160
    phone = Image.new('RGB', (phone_size * len(ITEMS), phone_size))
    for index, kind in enumerate(ITEMS):
        avatar = compose_held(current_by_kind[kind], held, background).resize(
            (phone_size, phone_size), Image.Resampling.LANCZOS)
        phone.paste(avatar, (index * phone_size, 0))
    phone.save(OUT / 'telefon_160px.png')
    pets = [r for r in records if r['key'].startswith('pet:')]
    sheet(pets, held, background, 'Top', columns=4).save(OUT / 'hayvan_13-tur.png')
    payload_path.unlink(missing_ok=True)
    baseline_path.unlink(missing_ok=True)
    print(f'Paftalar üretildi: {OUT}')


if __name__ == '__main__':
    main()

"""Export production avatar parts and render offline arm review sheets.

Run ``python gelistirme/kol_duzelt/kontrol.py``. It uses Vite SSR for the
registered scene parts and Pillow for the same 512px card composition.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

from uret import SHORT, garment_color_metrics

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'gelistirme/kol_duzelt/kontrol'
SIZE = 512
CELL = 300
SPECIES = ('dog', 'elephant', 'horse', 'unicorn', 'trex', 'kuromi', 'cat', 'rabbit')
BG = (232, 238, 230, 255)

spec = importlib.util.spec_from_file_location('parti1', ROOT / 'gelistirme/hayvan_parti/kontrol_parti1.py')
pil = importlib.util.module_from_spec(spec)
assert spec.loader
spec.loader.exec_module(pil)
sys.path.insert(0, str(ROOT / 'gelistirme/hayvan_parti'))
party_spec = importlib.util.spec_from_file_location('parti3', ROOT / 'gelistirme/hayvan_parti/kontrol_parti3.py')
party = importlib.util.module_from_spec(party_spec)
assert party_spec.loader
party_spec.loader.exec_module(party)


def export_layers(path: Path) -> None:
    """Fetch sceneParts through Vite SSR without starting a browser."""
    source = r'''
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const root = process.cwd()
const server = await createServer({configFile:false,configLoader:'runner',root,appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
try {
 const [{sceneParts},{ITEMS},{BG}] = await Promise.all([
  server.ssrLoadModule('/src/avatar/Avatar.tsx'),server.ssrLoadModule('/src/avatar/catalog.ts'),server.ssrLoadModule('/src/avatar/bg.ts')])
 const species = ['dog','elephant','horse','unicorn','trex','kuromi','cat','rabbit']
 const skins = ['skin_light','skin_wheat','skin_brown','skin_tan','skin_dark']
 const hairs = ['hair_short','hair_straight_long','hair_headscarf']
 const clothes = ITEMS.filter(x=>x.slot==='clothes')
 const base={hcolor:'hcolor_dark_brown',ccolor:'ccolor_gray',fshape:'fshape_oval',ears:'ears_small',eyes:'eyes_brown',face:'face_smile',brow:'brow_expression',nose:'nose_original',cheek:'cheek_none'}
 const records=[]
 for (const animal of species) {
 const sidePets=['dog','cat','rabbit']
 for (const item of clothes) { const eq={...base,pet:'pet_'+animal,...(sidePets.includes(animal)?{pose:'pose_side'}:{}),clothes:item.id,skin:'skin_wheat',hair:'hair_short'}; const current=sceneParts(animal,eq,'arm-audit-'+animal+'-'+item.id,null,true); records.push({animal,key:'outfit:'+item.id,...current}) }
  for (const skin of skins) for (const hair of hairs) { const eq={...base,pet:'pet_'+animal,...(sidePets.includes(animal)?{pose:'pose_side'}:{}),clothes:'clothes_tshirt',skin,hair}; const current=sceneParts(animal,eq,'arm-audit-'+animal+'-'+skin+'-'+hair,null,true); records.push({animal,key:`variant:${skin}:${hair}`,...current}) }
 }
 const manifest=JSON.parse(await (await import('node:fs/promises')).readFile(resolve(root,'public/av/manifest.json'),'utf8'))
 await writeFile(process.argv[2],JSON.stringify({records,background:BG.none,clothes:clothes.map(x=>({id:x.id,name:x.name,layer:x.raw.layer})) ,cards:Object.fromEntries(species.map(s=>[s,manifest.slots.pet.items.find(x=>x.id==='pet_'+s)?.image??`pet/${s}.webp`]))}))
} finally { await server.close() }
'''
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', dir=ROOT / 'gelistirme/kol_duzelt', delete=False) as handle:
        handle.write(source)
        script = Path(handle.name)
    try:
        subprocess.run(['node', str(script), str(path)], cwd=ROOT, check=True)
    finally:
        script.unlink(missing_ok=True)


def export_head_baseline(path: Path) -> None:
    """Build HEAD sources in /tmp and export one old card per species."""
    with tempfile.TemporaryDirectory(prefix='kol-head-') as temp_dir:
        temp = Path(temp_dir)
        with tempfile.TemporaryFile() as archive:
            subprocess.run(['git', 'archive', '7c5c64e', 'src', 'package.json'], cwd=ROOT, stdout=archive, check=True)
            archive.seek(0)
            with tarfile.open(fileobj=archive) as bundle:
                bundle.extractall(temp, filter='data')
        (temp / 'node_modules').symlink_to(ROOT / 'node_modules', target_is_directory=True)
        public = temp / 'public'
        public.mkdir(exist_ok=True)
        old_av = public / 'av'
        if old_av.exists():
            import shutil
            shutil.rmtree(old_av)
        old_av.symlink_to(ROOT / 'public/av', target_is_directory=True)
        source = r'''
import {createServer} from 'vite'
import {writeFile} from 'node:fs/promises'
const root=process.cwd()
const server=await createServer({configFile:false,configLoader:'runner',root,appType:'custom',server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
try {
 const [{sceneParts},{BG}]=await Promise.all([server.ssrLoadModule('/src/avatar/Avatar.tsx'),server.ssrLoadModule('/src/avatar/bg.ts')])
 const species=['dog','elephant','horse','unicorn','trex','kuromi','cat','rabbit']
 const base={hcolor:'hcolor_dark_brown',ccolor:'ccolor_gray',fshape:'fshape_oval',ears:'ears_small',eyes:'eyes_brown',face:'face_smile',brow:'brow_expression',nose:'nose_original',cheek:'cheek_none',clothes:'clothes_tshirt',skin:'skin_wheat',hair:'hair_short'}
 const sidePets=['dog','cat','rabbit']
 const records=species.map(animal=>{const eq={...base,pet:'pet_'+animal,...(sidePets.includes(animal)?{pose:'pose_side'}:{})};const s=sceneParts(animal,eq,'head-baseline-'+animal,null,true);return {animal,kid:s.kid,kidBox:s.kidBox,contact:s.contact,encounter:s.encounter}})
 await writeFile(process.argv[2],JSON.stringify({records,background:BG.none}))
} finally {await server.close()}
'''
        script = temp / 'baseline.mjs'
        script.write_text(source)
        subprocess.run(['node', str(script), str(path)], cwd=temp, check=True)


def box(record: dict) -> tuple[int, int, int]:
    b = record.get('kidBox') or {'x': -.225, 'y': .035, 'size': 1.16}
    return round(float(b['x']) * SIZE), round(float(b['y']) * SIZE), round(float(b['size']) * SIZE)


def animal_layer(record: dict, route: str | None = None) -> Image.Image:
    canvas = Image.new('RGBA', (SIZE, SIZE))
    encounter, contact = record.get('encounter'), record.get('contact')
    if encounter:
        path, (x, y, scale) = route or encounter['rest'], encounter['box']
    elif contact:
        path, (x, y, scale) = contact['pet'], (contact['x'], contact['y'], contact['size'])
    else:
        return canvas
    extent = round(scale * SIZE)
    image = pil.load(path).resize((extent, extent), Image.Resampling.LANCZOS)
    canvas.alpha_composite(image, (round(x * SIZE), round(y * SIZE)))
    return canvas


def compose(record: dict, route: str | None = None, card_background: Image.Image | None = None,
            clip: Image.Image | None = None, pet_behind: bool = False) -> Image.Image:
    frame = Image.new('RGBA', (SIZE, SIZE))
    ground = (record.get('contactLayout') or {}).get('ground')
    if ground and len(ground) >= 3:
        left, bottom, width_pct = ground
        width = max(1, round(SIZE * width_pct / 100))
        height = max(1, round(SIZE * .05))
        shadow = Image.new('RGBA', (SIZE, SIZE))
        x, y = SIZE * left / 100, SIZE * (1 - bottom / 100)
        patch = bytearray(width * height * 4)
        denominator = .72 * (2 ** .5)
        for row in range(height):
            dy = (row + .5) - height / 2
            for column in range(width):
                dx = (column + .5) - width / 2
                radius = ((dx / (width / 2)) ** 2 + (dy / (height / 2)) ** 2) ** .5
                alpha = round(76 * max(0, 1 - radius / denominator))
                offset = (row * width + column) * 4
                patch[offset:offset + 4] = bytes((87, 58, 37, alpha))
        patch_image = Image.frombytes('RGBA', (width, height), bytes(patch))
        shadow.alpha_composite(patch_image, (round(x - width / 2), round(y - height / 2)))
        frame.alpha_composite(party.apply_mask(shadow, party.css_clip('.av-clip-encounter')))

    animal = animal_layer(record, route)
    behind = pet_behind or bool((record.get('contactLayout') or {}).get('petBehind'))
    if behind:
        frame.alpha_composite(animal)
    kid = pil.compose_parts(record['kid'])
    x, y, extent = box(record)
    frame.alpha_composite(kid.resize((extent, extent), Image.Resampling.LANCZOS), (x, y))
    if not behind:
        frame.alpha_composite(animal)
    clip = clip or party.css_clip('.av-clip-encounter')
    foreground = Image.new('RGBA', frame.size)
    foreground.alpha_composite(party.apply_mask(frame, clip))
    background = (card_background or Image.new('RGBA', frame.size, BG)).copy()
    background.alpha_composite(foreground)
    return background


def measure(record: dict, clip: Image.Image) -> dict:
    x, y, extent = box(record)

    def place(part: dict) -> Image.Image:
        canvas = Image.new('L', (SIZE, SIZE))
        alpha = pil.render_part(part).getchannel('A')
        canvas.paste(alpha.resize((extent, extent), Image.Resampling.LANCZOS), (x, y))
        return ImageChops.multiply(canvas, clip)

    animal = ImageChops.multiply(animal_layer(record).getchannel('A'), clip)
    arm = place(record['contactSleeve'])
    palm = place(record['contactFlesh'])
    return {
        'pose': record['contactLayout']['pose'],
        'armAnimalOverlapPixels': sum(px > 24 for px in ImageChops.multiply(arm, animal).tobytes()),
        'palmAnimalOverlapPixels': sum(px > 24 for px in ImageChops.multiply(palm, animal).tobytes()),
    }


def animal_silhouette(record: dict, clip: Image.Image) -> dict:
    """Measure rendered animal alpha after the card's CSS crop."""
    visible = ImageChops.multiply(animal_layer(record).getchannel('A'), clip)
    visible = visible.point(lambda value: 255 if value > 24 else 0)
    bounds = visible.getbbox()
    return {'heightPixels': bounds[3] - bounds[1] if bounds else 0,
            'bbox': list(bounds) if bounds else None}


def outfit_sheet(group, background, clip):
    columns = 4
    sheet = Image.new('RGB', (columns * CELL, ((len(group) + columns - 1) // columns) * CELL), 'white')
    for index, record in enumerate(group):
        frame = compose(record, card_background=background, clip=clip)
        cell = frame.convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS)
        draw = ImageDraw.Draw(cell)
        draw.rectangle((0, 0, CELL, 20), fill=(30, 34, 32))
        draw.text((4, 3), record['key'], fill='white')
        sheet.paste(cell, (index % columns * CELL, index // columns * CELL))
    return sheet


def render_long_sleeve_comparison(clothes, before_dir):
    species = (('dog', 'Köpek'), ('unicorn', 'Unicorn'))
    crop_top = 154
    label_height = 22
    row_height = CELL - crop_top + label_height
    garments = [(i, item['name']) for i, item in enumerate(clothes)
                if item['id'].removeprefix('clothes_') not in SHORT]
    comparison = Image.new('RGB', (4 * CELL, label_height + len(garments) * row_height), (30, 34, 32))
    draw = ImageDraw.Draw(comparison)
    font = pil.font(13)
    for species_index, (animal, name) in enumerate(species):
        path = f'{animal}_14-kiyafet.png'
        with Image.open(before_dir / path) as old, Image.open(OUT / path) as new:
            for version_index, (version, label) in enumerate(((old, 'Önce'), (new, 'Sonra'))):
                x = (2 * species_index + version_index) * CELL
                draw.text((x + 7, 3), f'{name} · {label}', font=font, fill='white')
                for row, (index, garment) in enumerate(garments):
                    left, top = index % 4 * CELL, index // 4 * CELL
                    crop = version.crop((left, top + crop_top, left + CELL, top + CELL))
                    y = label_height + row * row_height
                    draw.text((x + 7, y + 3), garment, font=font, fill='white')
                    comparison.paste(crop, (x, y + label_height))
    comparison.save(OUT / 'uzun_kol_once-sonra.png')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--species', choices=SPECIES, action='append')
    parser.add_argument('--export-only', action='store_true')
    parser.add_argument('--long-sleeves-before', type=Path,
                        help='Regenerate the outfit sheets and compare them with saved sheets in this directory')
    args = parser.parse_args()
    if args.long_sleeves_before:
        if args.long_sleeves_before.resolve() == OUT:
            parser.error('The before sheets must be outside the output directory.')
        for animal in ('dog', 'unicorn'):
            if not (args.long_sleeves_before / f'{animal}_14-kiyafet.png').is_file():
                parser.error(f'Missing before sheet for {animal}.')
    OUT.mkdir(parents=True, exist_ok=True)
    payload_path = OUT / 'katmanlar.json'
    export_layers(payload_path)
    if args.export_only:
        print(f'Katman verisi dışa aktarıldı: {payload_path}')
        return
    payload = json.loads(payload_path.read_text())
    records = payload['records']
    background, _, _ = party.avatar_masks(payload['background'])
    encounter_clip = party.css_clip('.av-clip-encounter')
    report_path = OUT / 'olcum.json'
    if args.long_sleeves_before:
        report = json.loads(report_path.read_text()) if report_path.exists() else {}
        cells = report.setdefault('cells', {})
        for animal in SPECIES:
            outfits = [r for r in records if r['animal'] == animal and r['key'].startswith('outfit:')]
            outfit_sheet(outfits, background, encounter_clip).save(OUT / f'{animal}_14-kiyafet.png')
            for record in outfits:
                cells[f"{animal}:{record['key']}"] = measure(record, encounter_clip)
        render_long_sleeve_comparison(payload['clothes'], args.long_sleeves_before)
        report['longSleeveColor'] = garment_color_metrics(records)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        payload_path.unlink()
        return

    baseline_path = OUT / 'head_oncesi.json'
    export_head_baseline(baseline_path)
    baseline = json.loads(baseline_path.read_text())
    old_by_species = {r['animal']: r for r in baseline['records']}
    old_clip = party.rounded_mask('0%', '0 0 26% 26% / 0 0 14% 14%')
    metrics = {}
    comparison_rows = []
    animal_sizes = {}
    for animal in args.species or SPECIES:
        rows = [r for r in records if r['animal'] == animal]
        outfit = [r for r in rows if r['key'].startswith('outfit:')]
        variants = [r for r in rows if r['key'].startswith('variant:')]
        reference = next(r for r in rows if r['key'] == 'variant:skin_wheat:hair_short')
        old_record = old_by_species[animal]
        comparison_clip = encounter_clip if old_record.get('encounter') else old_clip
        old_scene = compose(old_record, card_background=background, clip=comparison_clip,
                            pet_behind=animal in ('cat', 'rabbit'))
        new_scene = compose(reference, card_background=background, clip=encounter_clip)
        old_silhouette = animal_silhouette(old_record, comparison_clip)
        new_silhouette = animal_silhouette(reference, encounter_clip)
        animal_sizes[animal] = {
            'oldPixels': old_silhouette['heightPixels'],
            'newPixels': new_silhouette['heightPixels'],
            'newOverOld': (round(new_silhouette['heightPixels'] / old_silhouette['heightPixels'], 4)
                           if old_silhouette['heightPixels'] else None),
            'oldVisibleBounds': old_silhouette['bbox'],
            'newVisibleBounds': new_silhouette['bbox'],
            'measurement': 'Alpha bbox height after scene placement and card CSS clipping, threshold 24/255, 512px canvas.',
        }
        comparison = Image.new('RGB', (CELL * 2, CELL), 'white')
        comparison.paste(old_scene.convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS), (0, 0))
        comparison.paste(new_scene.convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS), (CELL, 0))
        labels = ImageDraw.Draw(comparison)
        labels.rectangle((0, 0, CELL * 2, 20), fill=(30, 34, 32))
        labels.text((4, 3), f'{animal} · eski', fill='white')
        labels.text((CELL + 4, 3), f'{animal} · yeni', fill='white')
        comparison.save(OUT / f'{animal}_eski-yeni.png')
        comparison_rows.append(comparison)
        for name, group in [('14-kiyafet', outfit), ('ten-sac', variants)]:
            for record in group:
                metrics[f"{animal}:{record['key']}"] = measure(record, encounter_clip)
            outfit_sheet(group, background, encounter_clip).save(OUT / f'{animal}_{name}.png')
        encounter = reference.get('encounter')
        if encounter:
            routes = [encounter['rest'], *encounter['reaction']['frames']]
            reactions = Image.new('RGB', (CELL * len(routes), CELL), 'white')
            for index, route in enumerate(routes):
                shot = compose(reference, route, background, encounter_clip)
                reactions.paste(shot.convert('RGB').resize((CELL, CELL), Image.Resampling.LANCZOS), (index * CELL, 0))
                draw = ImageDraw.Draw(reactions)
                draw.rectangle((index * CELL, 0, (index + 1) * CELL, 20), fill=(30, 34, 32))
                draw.text((index * CELL + 4, 3), 'Dinlenme' if index == 0 else f'Tepki {index}', fill='white')
            reactions.save(OUT / f'{animal}_tepki.png')
    if len(comparison_rows) == len(SPECIES):
        all_comparisons = Image.new('RGB', (CELL * 2, CELL * len(comparison_rows)), 'white')
        for index, row in enumerate(comparison_rows):
            all_comparisons.paste(row, (0, index * CELL))
        all_comparisons.save(OUT / 'hepsi_eski-yeni.png')
    report_path.write_text(json.dumps({
        'baselineCommit': '7c5c64e',
        'animalHeightComparison': animal_sizes,
        'cells': metrics,
        'longSleeveColor': garment_color_metrics(records),
    }, ensure_ascii=False, indent=2) + '\n')
    payload_path.unlink(missing_ok=True)
    baseline_path.unlink(missing_ok=True)
    print(f'Üretim sahneleri: {len(records)} · çıktı: {OUT}')


if __name__ == '__main__':
    main()

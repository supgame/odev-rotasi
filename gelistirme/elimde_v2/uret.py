"""Register the Elimde illustration and derive the 14 catalog garments."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import RBFInterpolator

HERE = Path(__file__).resolve().parent
AV = HERE.parents[1] / 'public/av'
OUT = AV / 'held'
RAW = HERE / 'kontrol/imagegen_ham'
sys.path.insert(0, str(HERE.parent / 'avatar_uretim/v2_kiyafet'))
from uyarla import (  # noqa: E402
    GARMENTS, XX, YY, albedo_pattern, blur, load, lum, polygon, row_extents,
    save_mask, save_rgba,
)

SHORT = {'tshirt', 'overalls', 'striped_tee', 'football', 'dress', 'princess', 'plaid_shirt'}
# Elimde için ayrı çizilmiş yakalar. Forma ve montun kumaş boyası maskeleri
# yeni yakaları izler. Yağmurluğun gri astarı özgün maskesini kullanır.
TAILORED_LAYERS = {
    'football': {
        'body': 'held/tailored/football-body-v1.webp',
        'clothMask': 'held/tailored/football-cloth-mask-v1.webp',
    },
    'winter_coat': {
        'body': 'held/tailored/winter_coat-body-v1.webp',
        'clothMask': 'held/tailored/winter_coat-cloth-mask-v1.webp',
    },
    'raincoat': {'body': 'held/tailored/raincoat-body-v1.webp'},
}
SKIN_REF = 184
SCALE_X, SCALE_Y = .244, .216
NECK_X, NECK_Y = 252, 276
# Measured on the source illustration, from shoulder through bent elbow to cuff.
# Each segment crosses one arm from its outside contour to the inside seam.
LEFT_SECTIONS = [
    ((219, 324), (382, 352), 335),
    ((107, 516), (336, 553), 372),
    ((73, 709), (265, 735), 412),
    ((54, 827), (219, 782), 446),
    ((145, 959), (262, 826), 471),
    ((318, 1024), (334, 895), 506),
]


def card_point(x, y):
    return (NECK_X + (x - 628) * SCALE_X, NECK_Y + (y - 106) * SCALE_Y)


def source_polygon(points):
    return polygon([card_point(x, y) for x, y in points])


def register():
    source = Image.open(RAW / 'two-hands-1.png').convert('RGBA')
    x0, y0 = card_point(0, 0)
    body = np.array(source.transform(
        (512, 512), Image.Transform.AFFINE,
        (1 / SCALE_X, 0, -x0 / SCALE_X, 0, 1 / SCALE_Y, -y0 / SCALE_Y),
        Image.Resampling.BICUBIC,
    ), dtype=np.float32)
    body[..., 3] = np.clip((body[..., 3] - 12) * 255 / 243, 0, 255)
    # The generated skin is warm and the tee is charcoal. The local outline
    # follows the illustration even at the scallops between the fingers.
    warm = (body[..., 0] - body[..., 1] > 18) & (body[..., 0] > 114)
    warm &= body[..., 3] > 40
    flesh = ndi.binary_fill_holes(ndi.binary_closing(warm, iterations=1))
    around = ndi.binary_dilation(flesh, iterations=2)
    neck = around & (YY < 323)
    arms = around & (YY > 369)
    # Include both palms in the foreground. The item never reaches their cut
    # along the open forearm, so the complete original wrist remains visible.
    hand_window = (
        source_polygon([(316, 887), (339, 876), (627, 740), (627, 1075),
                        (347, 1075), (319, 1033), (303, 975)]) |
        source_polygon([(932, 887), (907, 875), (627, 740), (627, 1075),
                        (901, 1075), (932, 1033), (949, 975)])
    )
    hands = hand_window & around & (YY > 410)
    return body, neck, arms, hands


def sample(data, x, y):
    if data.ndim == 2:
        return ndi.map_coordinates(data, [y, x], order=1, mode='nearest')
    return np.stack([sample(channel, x, y) for channel in np.moveaxis(data, -1, 0)], axis=-1)


def arm_coordinates(side, region):
    points, values = [], []
    for outer, inner, row in LEFT_SECTIONS:
        if side == 'right':
            outer, inner = (1250 - outer[0], outer[1]), (1250 - inner[0], inner[1])
        outer, inner = np.array(card_point(*outer)), np.array(card_point(*inner))
        for width in (0, .5, 1):
            points.append(outer + (inner - outer) * width)
            values.append((width, row))
    warp = RBFInterpolator(points, values)
    width, row = warp(np.column_stack([XX[region], YY[region]])).T
    return np.clip(width, 0, 1), np.clip(row, 335, 511)


def garment_layers(item, body, neck, arms, hands):
    gid = item['id']
    key = GARMENTS[gid]['src']
    alpha = body[..., 3]
    light = lum(body[..., :3])
    skin = (neck | (arms if key in SHORT else hands))
    skin_weight = blur(skin.astype(np.float32), .53)
    skin_mask = skin_weight * np.clip((light - 43) / 82, 0, 1) * (alpha > 0)
    fabric = 1 - skin_weight
    if key == 'tshirt':
        cloth = fabric * (alpha > 0)
        return body, skin_mask, cloth, float(np.median(light[(cloth > .99) & (YY > 333) & (YY < 400) & (XX > 214) & (XX < 291)]))

    cfg = GARMENTS[gid]
    preserve_shoulder = key == 'hoodie' or cfg.get('preserve_shoulder', False)
    donor = load(AV / item.get('poseLayer', item['layer']))
    mask = load(AV / item['mask'], 'L') / 255 if item.get('mask') else np.zeros_like(XX)
    opaque = donor[..., 3] > 230
    interior = ndi.binary_erosion(opaque, iterations=3, border_value=1) if preserve_shoulder else opaque
    nearest = tuple(ndi.distance_transform_edt(~interior, return_distances=False, return_indices=True))
    rgb = donor[..., :3]
    if GARMENTS[gid]['kind'] == 'pattern':
        rgb, _ = albedo_pattern(donor)
    rgb = rgb[nearest]
    mask = mask[nearest]

    x = 256 + (XX - 252) * 1.05
    y = np.interp(YY, [286, 312, 344, 395, 511], [307, 321, 363, 422, 511])
    if key == 'hoodie':
        # Wrap the normal hood closer to the neckline. The soft outside fold
        # ends above the shoulder seam when the arms bend forward.
        hood = np.interp(YY, [285, 312, 346, 385], [.1, .35, .3, 0])
        x += (XX - 252) * hood
        y = np.interp(YY, [286, 312, 344, 395, 511], [302, 321, 369, 422, 511])
    textile, tint = sample(rgb, x, y), sample(mask, x, y)
    if key == 'hoodie':
        shoulder = np.clip((np.abs(XX - 252) - 72) / 26, 0, 1)
        shoulder *= np.interp(YY, [300, 335, 365, 387], [0, 1, .85, 0])
        sleeve_x = 256 + (XX - 252) * .83
        sleeve_y = y + 53
        textile = textile * (1 - shoulder[..., None]) + sample(rgb, sleeve_x, sleeve_y) * shoulder[..., None]
        tint = tint * (1 - shoulder) + sample(mask, sleeve_x, sleeve_y) * shoulder
    # The short donor sleeves already terminate at the pose sleeve seam.
    if key in SHORT:
        fold = np.clip(1 + (light - blur(light, 3)) / 145, .83, 1.14)
        textile *= fold[..., None]
    else:
        lo, hi = row_extents(opaque)
        valid = np.flatnonzero(np.isfinite(lo))
        # The new donors already carry their drawn shoulder seams. Keep that
        # chest artwork above the bend and blend to the arm texture at the elbow.
        transition = np.clip((YY - 365) / 62, 0, 1) if preserve_shoulder else 1
        for side, points in (
            ('left', [(40, 590), (212, 320), (381, 349), (358, 546), (308, 702),
                      (245, 779), (303, 869), (354, 918), (349, 1043), (25, 1035)]),
            ('right', [(1210, 590), (1038, 320), (869, 349), (892, 546), (942, 702),
                       (1005, 779), (947, 869), (896, 918), (901, 1043), (1225, 1035)]),
        ):
            sleeve = source_polygon(points)
            weight = blur(sleeve.astype(np.float32), 2.4)
            # Parts of the bent arm below the original tee seam are guaranteed
            # sleeve; the upper join continues smoothly into the chest donor.
            weight = np.maximum(weight, blur((arms & sleeve).astype(np.float32), .8))
            weight *= transition
            region = (weight > .003) & (alpha > 0)
            across, row = arm_coordinates(side, region)
            if key == 'superhero':
                sx = 145 + 28 * across
                sx = sx if side == 'left' else 511 - sx
            elif side == 'left':
                sx = np.interp(row, valid, lo[valid]) + 4 + 40 * across
            else:
                sx = np.interp(row, valid, hi[valid]) - 4 - 40 * across
            local = sample(rgb, sx, row)
            local_mask = sample(mask, sx, row)
            w = weight[region, None]
            textile[region] = textile[region] * (1 - w) + local * w
            tint[region] = tint[region] * (1 - w[:, 0]) + local_mask * w[:, 0]
        # Ink at the drawn elbow and the outer contour. The donor above also
        # retains its actual cuffs, panels, piping and winter coat seams.
        cuff = ndi.distance_transform_edt(~hands)
        edge = ndi.distance_transform_edt(alpha > 120)
        ink = np.clip((2.25 - edge) / 1.4, 0, 1)
        ink = np.maximum(ink, (cuff < 3.3) * .42 * (YY > 420))
        textile = textile * (1 - ink[..., None]) + [62, 43, 33] * ink[..., None]
        tint *= 1 - ink

    # Keep the source's dark outline on short sleeves and around the neck.
    edge = ndi.distance_transform_edt(alpha > 120)
    line = np.clip((63 - light) / 32, 0, 1) * np.clip((3.4 - edge) / 2.6, 0, 1)
    textile = textile * (1 - line[..., None]) + body[..., :3] * line[..., None]
    pixels = body[..., :3] * skin_weight[..., None] + textile * fabric[..., None]
    return np.dstack([pixels, alpha]), skin_mask, tint * fabric * (alpha > 0), item.get('ref')


def make_poses(selected=None):
    body, neck, arms, hands = register()
    hands_alpha = blur(hands.astype(np.float32), .44)
    catalog = json.loads((AV / 'manifest.json').read_text())['slots']['clothes']['items']
    result = {}
    for item in catalog:
        if selected is not None and item['id'] not in selected and item['id'].removeprefix('clothes_') not in selected:
            continue
        prefix = GARMENTS[item['id']]['src']
        tailored = TAILORED_LAYERS.get(prefix, {})
        for path in tailored.values():
            if not (AV / path).is_file():
                raise FileNotFoundError(AV / path)
        torso, skin, tint, cloth_ref = garment_layers(item, body, neck, arms, hands)
        front = torso.copy()
        # The alpha in the common body stays intact, so a moving item can
        # uncover the grip. The front pixels always come from that same body.
        front[..., 3] *= hands_alpha
        entry = {'skinRef': SKIN_REF}
        for field, suffix, pixels, save in (
            ('body', 'body', torso, save_rgba),
            ('skinMask', 'skin-mask', skin, save_mask),
            ('front', 'front', front, save_rgba),
        ):
            path = f'{prefix}-{suffix}.webp'
            save(pixels, OUT / path)
            entry[field] = f'held/{path}'
        entry['frontSkinMask'] = entry['skinMask']
        if cloth_ref is not None:
            path = f'{prefix}-cloth-mask.webp'
            save_mask(tint, OUT / path)
            entry['clothMask'] = f'held/{path}'
            entry['clothRef'] = cloth_ref
        entry.update(tailored)
        result[item['id']] = entry
    poses_path = OUT / 'poses.json'
    if selected and poses_path.exists():
        poses = json.loads(poses_path.read_text())
        poses.update(result)
    else:
        poses = result
    poses_path.write_text(json.dumps(poses, indent=2) + '\n')


def object_sprite(name, bounds, rotation=0):
    art = Image.open(RAW / f'{name}.png').convert('RGBA')
    # Very low alpha outside the illustrated contour is a generation artifact.
    art.putalpha(art.getchannel('A').point(lambda a: round(max(0, a-12)*255/243)))
    art = art.crop(art.getbbox())
    if rotation:
        art = art.rotate(rotation, Image.Resampling.BICUBIC, expand=True)
        art = art.crop(art.getbbox())
    x, y, width, height = bounds
    canvas = Image.new('RGBA', (512, 512))
    canvas.paste(art.resize((width, height), Image.Resampling.LANCZOS), (x, y))
    return canvas


def save_object(name, art):
    path = f'{name}.webp'
    art.save(OUT / path, 'WEBP', lossless=True)
    return f'held/{path}'


def normalized(*coordinates):
    return [round(value / 512, 6) for value in coordinates]


def make_objects():
    layouts = {
        'football': ((181, 335, 142, 142), (252, 406), 0),
        'book': ((161, 360, 182, 99), (251, 416), 0),
        'toycar': ((175, 360, 154, 85), (252, 403), 0),
        'flower': ((194, 318, 152, 170), (247, 445), -26),
        'kite': ((377, 79, 135, 230), (450, 147), 36),
    }
    art = {}
    reel = (208, 416, 87, 58)
    for name, (bounds, pivot, rotation) in layouts.items():
        source = 'toycar-3' if name == 'toycar' else f'{name}-1'
        image = object_sprite(source, bounds, rotation)
        x, y, width, height = reel if name == 'kite' else bounds
        entry = {
            'item': save_object(f'{name}-item', image),
            'pivot': normalized(*pivot),
            'target': normalized(x - 8, y - 8, width + 16, height + 16),
        }
        if name == 'book':
            # Isolate the illustrated right leaf along its spine and printed edge.
            page = Image.new('L', image.size)
            ImageDraw.Draw(page).polygon([(251, 379), (273, 370), (304, 363), (328, 363),
                                          (334, 441), (295, 443), (268, 449), (251, 453)], fill=255)
            image.putalpha(ImageChops.multiply(image.getchannel('A'), page))
            entry['page'] = save_object('book-page', image)
        if name == 'kite':
            entry['fixed'] = save_object('kite-reel', object_sprite('reel-1', reel))
            entry['string'] = {
                'from': normalized(245, 430), 'control': normalized(443, 346), 'to': normalized(*pivot),
            }
        art[name] = entry
    (OUT / 'art.json').write_text(json.dumps(art, indent=2) + '\n')


def pet_registration(rest_path, frames):
    with Image.open(AV / rest_path) as rest:
        alpha = rest.getchannel('A').point(lambda a: 255 if a > 20 else 0)
        x1, y1, x2, y2 = alpha.getbbox()
        bounds = [x1 / rest.width, y1 / rest.height,
                  (x2 - x1) / rest.width, (y2 - y1) / rest.height]
    return {'rest': rest_path, 'frames': frames, 'bounds': bounds}


def cradle_frames(pet, art):
    def read(layer):
        with Image.open(AV / art[layer]) as sprite:
            return sprite.convert('RGBA')

    base = read('pet')
    detail = read('detail')
    accessory = read('accessory') if art.get('accessory') else None

    def composite(name, detail_layer=None, angle=0):
        image = base.copy()
        if detail_layer is not None:
            image.alpha_composite(detail_layer)
        if accessory is not None:
            image.alpha_composite(accessory.rotate(
                angle, Image.Resampling.BICUBIC, center=art['reaction']['accessoryPivot'],
            ) if angle else accessory)
        return save_object(f'pet-{pet}-{name}', image)

    rest = composite('rest', detail)
    if pet == 'lion':
        frames = [composite('roar', read('reactionDetail')), rest]
    elif pet == 'panda':
        pivot = art['reaction']['pivot']
        frames = [
            composite(f'ear-{index}', detail.rotate(angle, Image.Resampling.BICUBIC, center=pivot))
            for index, angle in enumerate((-8, 5), 1)
        ]
    else:
        frames = [composite('blink', angle=8), composite('accessory', detail, angle=-5)]
    return pet_registration(rest, frames)


def register_pet_frames():
    manifests = {
        name: json.loads((AV / f'pose/{name}/manifest.json').read_text())
        for name in ('v2', 'reach')
    }
    encounters = {**manifests['v2']['encounters'], **manifests['reach']['encounters']}
    result = {
        key.rsplit('-', 1)[0]: pet_registration(encounter['rest'], encounter['reaction']['frames'])
        for key, encounter in encounters.items()
    }
    for pet in ('panda', 'capybara', 'lion'):
        result[pet] = cradle_frames(pet, manifests['v2']['companions'][pet])
    (OUT / 'pet-frames.json').write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    selected = sys.argv[1:] or None
    make_poses(selected)
    if selected is None:
        make_objects()
        register_pet_frames()

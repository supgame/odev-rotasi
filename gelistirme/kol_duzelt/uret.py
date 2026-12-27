"""ImageGen uzanma çizimlerinden iki poz ve 14 kıyafet üretir.

Çizilmiş siluet, dirsek ve el kıyafetlerde ortak kalır. Kaynak kıyafetin
göğüs çizimi satır bazında eğilir. Uzun kolun kumaşı omuz ve dirsek
kesitlerini izler, rengi gövdedeki aynı malzemeyle eşlenir. PNG kaynaklar
kontrol/imagegen_ham içindedir.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import RBFInterpolator

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
AV = ROOT / 'public/av'
OUT = AV / 'pose/reach'
RAW = HERE / 'kontrol/imagegen_ham'
TSHIRT_HEM = ROOT / 'gelistirme/v3_denetim/canli-atolye/temas/birlestir.mjs'
sys.path.insert(0, str(ROOT / 'gelistirme/avatar_uretim/v2_kiyafet'))
from uyarla import (  # noqa: E402
    GARMENTS, XX, YY, albedo_pattern, blur, box_mask, dye, flat_color, load, lum,
    polygon, row_extents, save_mask, save_rgba, sleeve_box,
)

N = 512
SKIN_REF = 175
# Ölçümler ham çizimde. Çokgenler boyanacak teni, kol dikişini ve el
# sınırını işaretler. Dış siluet için her zaman resmin kendi alfası kullanılır.
POSES = {
    'low': {
        'source': 'reach-low-1.png', 'neck': (552, 303), 'stretch': (.37, .275),
        'neck_skin': [(464, 295), (638, 295), (642, 365), (656, 395), (650, 412),
                      (621, 442), (587, 455), (551, 460), (515, 457), (476, 443),
                      (453, 421), (445, 403), (461, 377)],
        'left_skin': [(199, 722), (335, 741), (323, 788), (310, 839), (320, 882),
                      (295, 1046), (182, 1046)],
        'right_skin': [(769, 739), (788, 711), (822, 683), (853, 665), (889, 651),
                       (918, 728), (1000, 763), (1205, 719), (1220, 909), (810, 905)],
        'right_arm': [(808, 472), (925, 528), (978, 630), (1010, 705), (1240, 700),
                      (1240, 910), (770, 900), (742, 749), (746, 649), (766, 548)],
        'left_arm': [(252, 478), (306, 515), (346, 600), (365, 691), (304, 1100), (88, 1100), (115, 460)],
        'wrist': [(983, 775), (973, 855)], 'shoulder': (794, 479),
        'forearm': (908, 814), 'wrist_lift': 7,
    },
    'mid': {
        'source': 'reach-mid-1.png', 'neck': (498, 404), 'stretch': (.37, .335),
        'neck_skin': [(416, 397), (581, 397), (586, 462), (608, 492), (594, 523),
                      (567, 546), (533, 559), (497, 563), (461, 559), (432, 548),
                      (409, 527), (398, 500), (412, 471)],
        'left_skin': [(161, 818), (284, 851), (295, 862), (283, 898), (257, 1006),
                      (253, 1169), (127, 1169)],
        'right_skin': [(738, 792), (754, 762), (781, 731), (816, 707), (844, 694),
                       (879, 744), (989, 706), (1012, 659), (1240, 577), (1240, 803), (842, 923)],
        'right_arm': [(758, 550), (850, 590), (893, 643), (927, 681), (1240, 566),
                      (1240, 917), (758, 917), (707, 795), (710, 713), (727, 624)],
        'left_arm': [(207, 575), (264, 614), (316, 703), (327, 787), (246, 1190), (84, 1190), (93, 569)],
        'wrist': [(1003, 688), (1041, 757)], 'shoulder': (744, 557),
        'forearm': (902, 805), 'wrist_lift': 0,
    },
}
SHORT = {'tshirt', 'striped_tee', 'overalls', 'football', 'dress', 'princess', 'plaid_shirt'}
# Kesitler, omuzdan bileğe dış ve iç dikişi takip eder (kart koordinatları).
# Son değer aynı kesitin ayaktaki kıyafetteki satırıdır.
SLEEVE_SECTIONS = {
    'low': {
        'left': [((155, 325), (183, 325), 338), ((132, 355), (177, 355), 371),
                 ((111, 398), (177, 398), 414), ((120, 429), (173, 429), 445),
                 ((117, 456), (170, 456), 467), ((124, 512), (166, 512), 511)],
        'right': [((342, 330), (316, 354), 340), ((372, 367), (322, 386), 379),
                  ((374, 397), (336, 423), 421), ((384, 409), (350, 446), 462),
                  ((390.07, 415.24), (387.40, 437.53), 504)],
    },
    'mid': {
        'left': [((166, 331), (193, 331), 338), ((143, 360), (184, 360), 370),
                 ((125, 405), (183, 405), 409), ((115, 432), (179, 432), 436),
                 ((127, 465), (175, 465), 467), ((124, 512), (168, 512), 511)],
        'right': [((337, 329), (310, 357), 340), ((366, 371), (324, 392), 388),
                  ((373, 400), (337, 438), 435), ((384, 400), (366, 453), 465),
                  ((409.83, 386.14), (419.97, 409.26), 504)],
    },
}
# Göğüsteki asıl kumaşın örnek alanları, ayaktaki çizim koordinatlarında.
# Yaka, cep, arma, fermuar ve dinozorun açık renk göbek paneli dışarıda kalır.
TORSO_SWATCHES = {
    'hoodie': (207, 302, 422, 501),
    'tracksuit': (221, 249, 388, 508),
    'collared_sweater': (207, 305, 418, 509),
    'blazer': (194, 220, 405, 496),
    'astronaut': (232, 281, 483, 511),
    'doctor': (267, 324, 448, 501),
    'dinosaur': (169, 190, 400, 454),
    'winter_coat': (197, 240, 376, 505),
    'knight': (224, 286, 381, 423),
    'superhero': (220, 292, 415, 502),
}
KNIGHT_UNDERLAYER = (215, 292, 341, 365)
# İkinci turdaki çocuk kadrajları ve hayvan ölçekleri. Yalnız temas için
# hayvanın ötelemesi ve sahne gölgesinin konumu yeniden ayarlanır.
KID_BOX = {'x': -.123, 'y': .012, 'size': .983}
REACH_KID_BOX = {'x': -.0895, 'y': .077, 'size': .918}
SCENES = {
    'dog-side': ('low', KID_BOX, [-.005, .012, 1.01]),
    'elephant-reach': ('mid', KID_BOX, [.048, .117, .94]),
    'horse-reach': ('mid', REACH_KID_BOX, [.065, .073, .95]),
    'unicorn-reach': ('mid', REACH_KID_BOX, [.064, .076, .95]),
    'trex-reach': ('mid', REACH_KID_BOX, [.062, .072, .95]),
    'kuromi-reach': ('mid', REACH_KID_BOX, [.066, .067, .95]),
    'cat-side': ('low', KID_BOX, [.540, .531, .435]),
    'rabbit-side': ('low', KID_BOX, [.560, .554, .435]),
}


def donor_samples(item, config, pos, alpha, anatomic, right, left):
    """Göğüs satırlarını ve boyuna kol dokularını pozun piksel ızgarasına taşır."""
    donor = load(AV / item.get('poseLayer', item['layer']))
    cloth = load(AV / item['mask'], 'L') / 255 if item.get('mask') else np.zeros((N, N))
    opaque = donor[..., 3] > 100
    lo, hi = row_extents(opaque)
    torso_width = np.where(alpha & ~anatomic & ~right & ~left, 1, 0)
    target_lo, target_hi = row_extents(torso_width.astype(bool))
    rows = np.arange(N)
    stable = (target_hi - target_lo > 110) & (rows >= 355)
    target_lo = np.interp(rows, rows[stable], target_lo[stable])
    target_hi = np.interp(rows, rows[stable], target_hi[stable])
    collar_x = 254
    donor_y = np.interp(YY, [315, 339, 390, 508], [315, 351, 411, 511])
    # İç göğüs boyu, yaka ve desenleri koruyacak şekilde tek oranla oturur.
    chest_width = np.clip(target_hi - target_lo, 155, 225)
    donor_x = collar_x + (XX - 252) * (190 / chest_width[:, None])
    valid = np.isfinite(lo) & np.isfinite(hi)
    lo = np.interp(rows, rows[valid], lo[valid])
    hi = np.interp(rows, rows[valid], hi[valid])

    (wx0, wy0), (wx1, wy1) = pos['wrist']
    vx, vy = wx1-wx0, wy1-wy0
    wrist_center = ((wx0+wx1)/2, (wy0+wy1)/2)
    length = np.hypot(vx, vy)
    across = ((XX-wx0)*vx + (YY-wy0)*vy) / (length*length)
    along = ((XX-wx0)*vy - (YY-wy0)*vx) / length
    fx, fy = pos['forearm']
    sx, sy = pos['shoulder']
    bend = np.hypot(fx-sx, fy-sy) + np.hypot(fx-wrist_center[0], fy-wrist_center[1])
    wrist_to_elbow = np.hypot(fx-wrist_center[0], fy-wrist_center[1])
    path = np.where(along < -wrist_to_elbow,
                    -wrist_to_elbow - np.hypot(XX-fx, YY-fy), along)
    span = max(38, bend * .90)
    right_y = np.clip(503 + path * 146 / span, 337, 511)
    across = np.clip(across, .04, .96)
    ri = right_y.astype(int)
    li = np.clip(np.interp(YY, [338, 395, 490, 512], [345, 419, 503, 511]), 0, 511).astype(int)
    # Dış dikişten göğse, kaynakta her satırın gerçek kol genişliğini izler.
    left_u = np.clip((XX - target_lo[:, None] + 52) / 61, .03, .93)
    left_x = lo[li] + 4 + 46 * left_u
    right_x = hi[ri] - 4 - 48 * across

    def sample(arr, x, y):
        x = np.clip(x, 0, 511)
        yi = y.astype(int)
        x = np.clip(x, lo[yi] + 2, np.maximum(lo[yi] + 2, hi[yi] - 2))
        if arr.ndim == 2:
            return ndi.map_coordinates(arr, [y, x], order=1, mode='nearest')
        return np.stack([ndi.map_coordinates(channel, [y, x], order=1, mode='nearest')
                         for channel in np.moveaxis(arr, -1, 0)], -1)

    rgb = donor[..., :3]
    if config['kind'] == 'pattern':
        rgb, _ = albedo_pattern(donor)
    # Kaynak yakasının saydam pikselleri, boyun açıklığı farklı olan
    # çizime uygulandığında kumaşta siyah çizgi oluşturmamalı.
    interior = donor[..., 3] > 230
    nearest = tuple(ndi.distance_transform_edt(~interior, return_distances=False,
                                               return_indices=True))
    rgb = rgb[nearest]
    cloth = cloth[nearest]
    chest = sample(rgb, donor_x, donor_y)
    chest_mask = sample(cloth, donor_x, donor_y)
    if item['id'] == 'clothes_superhero':
        # Pelerin yakada ve göğüste kalır. Kolun örnek alanı pelerinin içindedir.
        right_x = 512 - np.clip(140 + 25 * across, 0, 512)
        left_x = 139 + 25 * left_u
    if item['id'] == 'clothes_football':
        # Futbol forması kısa. Omuz şeridi göğüsten, beyaz manşet donörden gelir.
        right_y = np.clip(457 + along * 2.0, 329, 449)
    right_rgb = sample(rgb, right_x, right_y)
    left_rgb = sample(rgb, left_x, li.astype(float))
    right_mask = sample(cloth, right_x, right_y)
    left_mask = sample(cloth, left_x, li.astype(float))
    return (chest, chest_mask, left_rgb, left_mask, right_rgb, right_mask, along, donor,
            donor_x, donor_y)


def sleeve_coordinates(name, side, area):
    sections = SLEEVE_SECTIONS[name][side]
    locations, values = [], []
    for outer, inner, row in sections:
        for width in (0, .5, 1):
            locations.append(np.array(outer) + width * (np.array(inner) - outer))
            values.append((width, row))
    warp = RBFInterpolator(locations, values)
    width, row = warp(np.column_stack((XX[area], YY[area]))).T
    return np.clip(width, 0, 1), np.clip(row, 335, 511)


def srgb_to_lab(rgb):
    rgb = rgb / 255
    linear = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)
    xyz = linear @ np.array([[.4124564, .2126729, .0193339],
                             [.3575761, .7151522, .1191920],
                             [.1804375, .0721750, .9503041]])
    xyz /= [.95047, 1, 1.08883]
    f = np.where(xyz > (6/29)**3, np.cbrt(xyz), xyz / (3 * (6/29)**2) + 4/29)
    x, y, z = f.T
    return np.column_stack((116*y - 16, 500*(x-y), 200*(y-z)))


def lab_to_srgb(lab):
    l, a, b = lab.T
    y = (l + 16) / 116
    f = np.column_stack((y + a / 500, y, y - b / 200))
    xyz = np.where(f > 6/29, f**3, 3 * (6/29)**2 * (f - 4/29))
    xyz *= [.95047, 1, 1.08883]
    linear = xyz @ np.array([[3.2404542, -.9692660, .0556434],
                             [-1.5371385, 1.8760108, -.2040259],
                             [-.4985314, .0415560, 1.0572252]])
    linear = np.clip(linear, 0, 1)
    return 255 * np.where(linear <= .0031308, 12.92 * linear, 1.055 * linear**(1/2.4) - .055)


def swatch_mask(x, y, bounds):
    left, right, top, bottom = bounds
    return (x >= left) & (x < right) & (y >= top) & (y < bottom)


def sleeve_materials(key, native):
    if key == 'knight':
        # Mavi kumaş, zırh plakaları ve perçinlerin altındaki ayrı malzemedir.
        blue = (native[..., 2] > native[..., 0] + 5) & (native[..., 0] < 87)
        return ((~blue, TORSO_SWATCHES[key]), (blue, KNIGHT_UNDERLAYER))
    if key == 'superhero':
        # Kırmızı pelerin omuzun üstünü örtmeye devam eder, gri kumaşla boyanmaz.
        cape = (native[..., 0] > native[..., 1] + 22) & (native[..., 0] > native[..., 2] + 16)
        return ((~cape, TORSO_SWATCHES[key]),)
    return ((np.ones(native.shape[:-1], dtype=bool), TORSO_SWATCHES[key]),)


def mapped_sleeve(name, side, key, donor, mask, chest, chest_mask, chest_x, chest_y,
                  fabric, weight, edge):
    area = (weight > .002) & (fabric > .001)
    u, y = sleeve_coordinates(name, side, area)
    opaque = donor[..., 3] > 230
    lo, hi = row_extents(opaque)
    rows = np.flatnonzero(np.isfinite(lo))
    # Dış çizginin içinden örnekle. Pelerinin altındaki kumaşın ayrı yolu var.
    if key == 'superhero':
        start = np.interp(y, [335, 398, 510], [145, 149, 148])
        x = start + 25*u
        x = x if side == 'left' else 511-x
    else:
        rim = 10 if key == 'tracksuit' else 5
        x = (np.interp(y, rows, lo[rows]) + rim + 44*u if side == 'left'
             else np.interp(y, rows, hi[rows]) - rim - 44*u)
    # Tam opak donör pikselleri kullan, dikişleri iki doğrultuda da çöz.
    nearest = tuple(ndi.distance_transform_edt(~opaque, return_distances=False, return_indices=True))
    native = np.column_stack([ndi.map_coordinates(donor[..., i][nearest], [y, x], order=1)
                              for i in range(3)])
    mapped_mask = ndi.map_coordinates(mask[nearest], [y, x], order=1)
    source_lab = srgb_to_lab(native)
    textile_lab = source_lab.copy()
    measure = (weight[area] > .9) & (edge[area] > 4) & (fabric[area] > .99)
    for material, bounds in sleeve_materials(key, native) if key in TORSO_SWATCHES else ():
        sample = material & measure
        ref = swatch_mask(chest_x, chest_y, bounds) & (fabric > .99)
        ref &= next(zone for zone, swatch in sleeve_materials(key, chest) if swatch == bounds)
        if not sample.any() or not ref.any():
            raise ValueError(f'Kumaş örneği boş: {name}/{key}/{side}')
        center = source_lab[sample].mean(axis=0)
        target = srgb_to_lab(chest[ref]).mean(axis=0)
        detail = source_lab[material] - center
        # Kaynak kumaşın kıvrımlarını koru, ince ve aşırı açık yansımaları bastır.
        detail[:, 0] = np.clip(detail[:, 0], -29, 17)
        textile_lab[material] = target + detail
        if mask.any():
            # Kumaşa sonradan uygulanan renk de omuz ve kolun aynı tonunu izler.
            mapped_mask[material] = np.mean(chest_mask[ref])
    rgb = np.zeros_like(chest)
    tint = np.zeros_like(weight)
    rgb[area] = lab_to_srgb(textile_lab)
    tint[area] = mapped_mask
    return rgb, tint


def register(config):
    src = Image.open(RAW / config['source']).convert('RGBA')
    sx, sy = config['stretch']
    nx, ny = config['neck']
    xs = np.where(XX < 332, XX, 332 + (XX - 332) * (sx / .267))
    mx = (xs - 253) / sx + nx
    def wrist_lift(x):
        return config['wrist_lift'] * np.clip((x - 340) / 63, 0, 1)

    my = (YY + wrist_lift(XX) - 291) / sy + ny
    body = np.stack([ndi.map_coordinates(np.asarray(channel), [my, mx], order=1)
                     for channel in src.split()], axis=-1).astype(np.float32)
    body[..., 3] = np.clip((body[..., 3] - 12) * 255 / 243, 0, 255)
    # Bel kesiti kart kıvrımının arkasına kadar devam eder.
    bottom = np.where((body[..., 3] > 128).any(1))[0][-1]
    if bottom < 511:
        body[bottom-7:] = body[bottom-10]
    if config is POSES['low']:
        body[479:, :192] = body[474, :192]
    def to_card(pt):
        x = (pt[0] - nx)*sx + 253
        if x > 332:
            x = 332 + (x-332)*.267/sx
        return (x, (pt[1]-ny)*sy + 291 - wrist_lift(x))
    pos = {key: [to_card(point) for point in config[key]]
           for key in ('neck_skin', 'left_skin', 'right_skin', 'right_arm', 'left_arm', 'wrist')}
    pos.update({key: to_card(config[key]) for key in ('shoulder', 'forearm')})
    return body, pos


def garment_color_metrics(records):
    """Kayıtlı WebP'lerde iki kolu ve aynı malzemeden göğüs örneklerini ölç."""
    clothes = json.loads((AV / 'manifest.json').read_text())['slots']['clothes']['items']
    by_id = {item['id']: item for item in clothes}
    result = {}
    for name, species in (('low', 'dog'), ('mid', 'unicorn')):
        config = POSES[name]
        raw, pos = register(config)
        silhouette = raw[..., 3] > 12
        edge = ndi.distance_transform_edt(raw[..., 3] >= 128)
        neck, right_skin, left_skin, right_arm, left_arm = (
            polygon(pos[k]) for k in ('neck_skin', 'right_skin', 'left_skin', 'right_arm', 'left_arm'))
        for record in records:
            if record['animal'] != species or not record['key'].startswith('outfit:'):
                continue
            gid = record['key'].removeprefix('outfit:')
            key = gid.removeprefix('clothes_')
            if key in SHORT:
                continue
            part = record['contactBody']
            assert record['contactLayout']['pose'] == name
            item = by_id[gid]
            _, _, _, _, _, _, along, _, chest_x, chest_y = donor_samples(
                item, GARMENTS[gid], pos, silhouette, neck | right_skin | left_skin, right_arm, left_arm)
            skin = neck | (right_skin & (along >= .9))
            cloth_interior = ~ndi.binary_dilation(skin, iterations=2)
            original = load(AV / part['src'])
            rendered = original
            for recolor in part['dyes']:
                mask = load(AV / recolor['mask'], 'L') / 255
                hex_color = recolor['color']
                color = [int(hex_color[i:i+2], 16) for i in (0, 2, 4)]
                rendered = np.rint(dye(rendered, mask, recolor['ref'], color))
            garment = result.setdefault(key, {})
            measurements = {}
            for side, arm, radius in (('left', left_arm, 2.8), ('right', right_arm, 3.2)):
                weight = blur(arm.astype(np.float32), radius)
                inner = (weight > .02) & (edge > 1) & ~skin
                sleeve = (weight > .9) & (edge > 4) & cloth_interior
                materials = {}
                channels = {'nativeDeltaE': original, 'renderedDeltaE': rendered}
                sums = dict.fromkeys(channels, 0.)
                total = 0
                for index, (material, bounds) in enumerate(sleeve_materials(key, original[..., :3])):
                    ref = swatch_mask(chest_x, chest_y, bounds) & cloth_interior & material
                    sample = sleeve & material
                    count = int(sample.sum())
                    if not count or not ref.any():
                        raise ValueError(f'Ölçüm alanı boş: {name}/{key}/{side}')
                    material_delta = {}
                    for metric, pixels in channels.items():
                        ref_lab = srgb_to_lab(pixels[ref, :3]).mean(axis=0)
                        sleeve_lab = srgb_to_lab(pixels[sample, :3]).mean(axis=0)
                        sums[metric] += (sleeve_lab - ref_lab) * count
                        material_delta[metric] = round(float(np.linalg.norm(sleeve_lab - ref_lab)), 2)
                    if key == 'knight':
                        materials[('armor', 'underlayer')[index]] = material_delta
                    total += count
                measurements[side] = {
                    **{metric: round(float(np.linalg.norm(sum_lab / total)), 2)
                       for metric, sum_lab in sums.items()},
                    'sleeveSamplePixels': total,
                    'interiorClothPixels': int(inner.sum()),
                    'interiorClothAlphaBelow255': int(np.count_nonzero(original[..., 3][inner] < 255)),
                    **({'materials': materials} if materials else {}),
                }
            garment[name] = measurements
    return {
        'method': 'CIE76 on mean D65 Lab of sleeve and matching torso fabric. Interior excludes '
                  'contours, skin and cape trim. Knight plates and underlayer have separate torso '
                  'references, weighted by sleeve sample area. Rendered values use sceneParts dyes.',
        'targetDeltaE': 8,
        'garments': result,
    }


def build_garments(name, config, items, selected=None):
    body, pos = register(config)
    silhouette = body[..., 3] > 12
    neck = polygon(pos['neck_skin'])
    right_skin = polygon(pos['right_skin'])
    left_skin = polygon(pos['left_skin'])
    if name == 'low':
        left_skin[479:, :192] = left_skin[474, :192]
    right_arm = polygon(pos['right_arm'])
    left_arm = polygon(pos['left_arm'])
    light = lum(body[..., :3])
    edge = ndi.distance_transform_edt(silhouette)
    hard_edge = ndi.distance_transform_edt(body[..., 3] >= 128)
    on_right = blur(right_arm.astype(np.float32), 3.2)
    on_left = blur(left_arm.astype(np.float32), 2.8)
    arms = np.maximum(on_left, on_right)
    # Yalnız tenin boyanması için eldeki koyu fırça çizgileri kısmen maskenin dışında kalır.
    anatomy = neck | right_skin | left_skin
    registered = {}
    for item in items:
        gid = item['id']
        if selected is not None and gid not in selected and gid.removeprefix('clothes_') not in selected:
            continue
        key = gid.removeprefix('clothes_')
        cfg = GARMENTS[gid]
        (chest, cm, left, lm, right, rm, along, donor, chest_x, chest_y) = donor_samples(
            item, cfg, pos, silhouette, anatomy, right_arm, left_arm)
        short = key in SHORT
        if short:
            skin = anatomy
        else:
            skin = neck | (right_skin & (along >= .9))
        sm = blur(skin.astype(np.float32), .55) * silhouette
        sm *= np.clip((light - 40) / 75, 0, 1)
        fabric = (1 - blur(skin.astype(np.float32), .55)) * silhouette
        alpha = body[..., 3]
        # Kaynak renk, desen ve dikişler kontrollü biçimde çizilmiş gölgeyle birleşir.
        if cfg['kind'] == 'pattern':
            shift = np.clip(light / 91, .55, 1.27)
            textile = (chest*(1-on_right[..., None]) + right*on_right[..., None]) * shift[..., None]
            textile = textile*(1-on_left[..., None]) + left*shift[..., None]*on_left[..., None]
        elif key == 'tshirt':
            textile = body[..., :3]
            cm = np.ones_like(XX)
        elif not short:
            donor_mask = load(AV / item['mask'], 'L') / 255 if item.get('mask') else np.zeros_like(XX)
            left, lm = mapped_sleeve(name, 'left', key, donor, donor_mask, chest, cm,
                                     chest_x, chest_y, fabric, on_left, hard_edge)
            right, rm = mapped_sleeve(name, 'right', key, donor, donor_mask, chest, cm,
                                      chest_x, chest_y, fabric, on_right, hard_edge)
            textile = chest*(1-on_right[..., None]) + right*on_right[..., None]
            textile = textile*(1-on_left[..., None]) + left*on_left[..., None]
            cm = (cm*(1-on_right) + rm*on_right)*(1-on_left) + lm*on_left
            border = np.clip((2.9-hard_edge) / 1.7, 0, 1) * arms
            textile = textile*(1-border[..., None]) + [57, 36, 29]*border[..., None]
            cm *= 1-border
            # Yalnız dış kenardaki yumuşatma alfa taşır. Kolun içi tam opak.
            alpha = np.where((arms > .02) & ~skin & (hard_edge > 1), 255, alpha)
        else:
            box = box_mask(sleeve_box(donor, cfg))
            base_color = flat_color(donor, box)
            if key == 'overalls':
                base_color = np.array([226, 158, 51])
            curve = blur(light, 2.2)
            drawn_fold = np.clip(1 + (light - curve) / 120, .82, 1.17)
            right = (.78*right + .22*base_color) * drawn_fold[..., None]
            left = (.78*left + .22*base_color) * drawn_fold[..., None]
            textile = chest*(1-on_right[..., None]) + right*on_right[..., None]
            textile = textile*(1-on_left[..., None]) + left*on_left[..., None]
            cm = (cm*(1-on_right) + rm*on_right)*(1-on_left) + lm*on_left
        # Açık renk giysilerde de ImageGen'in dış kahve konturu korunur.
        outline = np.clip((63-light)/33, 0, 1) * np.clip((4-edge)/2.6, 0, 1)
        if not short:
            outline *= 1 - arms
        outline = np.maximum(outline, np.clip((55-light)/25, 0, 1) * neck)
        if key == 'tshirt':
            outline = np.zeros_like(XX)
        textile = textile*(1-outline[..., None]) + body[..., :3]*outline[..., None]
        rgb = body[..., :3]*(1-fabric[..., None]) + textile*fabric[..., None]
        out = np.dstack([rgb, alpha])
        prefix = f'reach-{name}-{key}'
        body_path = OUT / f'{prefix}-body.webp'
        tailored_hem = name == 'low' and key == 'tshirt'
        if not tailored_hem:
            save_rgba(out, body_path)
        save_mask(sm, OUT / f'{prefix}-skin-mask.webp')
        entry = {
            'body': f'pose/reach/{prefix}-body.webp',
            'skinMask': f'pose/reach/{prefix}-skin-mask.webp',
        }
        if item.get('mask'):
            save_mask(cm * fabric, OUT / f'{prefix}-cloth-mask.webp')
            entry['clothMask'] = f'pose/reach/{prefix}-cloth-mask.webp'
            entry['clothRef'] = 85 if key == 'tshirt' else item['ref']
        if tailored_hem:
            # Temas tişörtünün eteği bu poz için ayrı çizilen ImageGen katmanından gelir.
            subprocess.run(
                ['node', str(TSHIRT_HEM), '--output', str(body_path), '--mask-dir', str(OUT)],
                check=True,
            )
        registered[item['layer']] = entry
    wrist = pos['wrist']
    a, b = [[round(v, 2) for v in point] for point in wrist]
    # Bilek düzleminin sağındaki çizilmiş avuç için ön katman ve denetim klibi.
    top_x = round(a[0] + (b[0]-a[0])*(0-a[1])/(b[1]-a[1]), 2)
    bottom_x = round(a[0] + (b[0]-a[0])*(512-a[1])/(b[1]-a[1]), 2)
    arm = 'L'.join(f'{x:.2f} {y:.2f}' for x, y in pos['right_arm'])
    return {'garments': registered, 'palmClip': f'M{top_x} 0H512V512H{bottom_x}Z',
            'armClip': f'M{arm}Z'}


def elephant_encounter(art, pet_box):
    raw = Image.open(RAW / 'elephant-hortum-1.png').convert('RGBA')
    alpha = raw.getchannel('A').point(lambda a: 0 if a <= 12 else a)
    raw.putalpha(alpha)
    raw = raw.crop(alpha.getbbox())
    # 2. turun gövde yüksekliği, ayak tabanı ve sağ kenarı.
    width = round(raw.width * 242 / raw.height)
    rest = Image.new('RGBA', (N, N))
    rest.alpha_composite(raw.resize((width, 242), Image.Resampling.LANCZOS), (503-width, 223))
    path = 'pose/reach/elephant-rest.webp'

    def shift(image, dx, dy):
        coords = [YY - dy, XX - dx]
        return np.stack([ndi.map_coordinates(ch, coords, order=1)
                         for ch in np.moveaxis(image, -1, 0)], axis=-1)

    curl = np.exp(-((XX-359)**2 / 42**2 + (YY-325)**2 / 29**2))
    curl *= np.clip((XX-295) / 37, 0, 1)
    rgba = shift(np.asarray(rest, dtype=np.float32), -4*curl, -30*curl)
    save_rgba(rgba, AV / path)
    weight = np.exp(-((XX-360)**2 / 27**2 + (YY-323)**2 / 19**2))
    frames = []
    for i, (dx, dy) in enumerate(((5, -7), (-2, 4)), 1):
        frame = shift(rgba, weight*dx, weight*dy)
        route = f'pose/reach/elephant-reaction-{i}.webp'
        save_rgba(frame, AV / route)
        frames.append(route)
    x, y, scale = pet_box
    return {**art, 'rest': path, 'box': pet_box,
            'target': [x+(503-width)*scale/N, y+223*scale/N, width*scale/N, 242*scale/N],
            'reaction': {**art['reaction'], 'frames': frames}}


def main(selected=None):
    OUT.mkdir(exist_ok=True)
    items = json.loads((AV / 'manifest.json').read_text())['slots']['clothes']['items']
    assert {item['id'] for item in items}.issubset(GARMENTS)
    poses = {name: build_garments(name, config, items, selected) for name, config in POSES.items()}
    manifest_path = OUT / 'manifest.json'
    if selected:
        manifest = json.loads(manifest_path.read_text())
        for name, pose in poses.items():
            manifest['poses'][name]['garments'].update(pose['garments'])
        manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
        return
    encounters = json.loads((AV / 'pose/v2/manifest.json').read_text())['encounters']
    legacy = json.loads((AV / 'pose/hero/placement.json').read_text())
    scenes = {}
    side_encounters = {}
    for scene, (pose, kid_box, pet_box) in SCENES.items():
        if scene == 'elephant-reach':
            side_encounters[scene] = elephant_encounter(encounters[scene], pet_box)
            encounters[scene] = side_encounters[scene]
        pet = encounters[scene]['rest'] if scene in encounters else legacy[scene]['pet']
        alpha = Image.open(AV / pet).convert('RGBA').getchannel('A')
        x0, _, x1, y1 = alpha.point(lambda a: 255 if a > 24 else 0).getbbox()
        x, y, size = pet_box
        scenes[scene] = {
            'pose': pose, 'kidBox': kid_box, 'petBox': pet_box,
            'ground': [round(100*(x+(x0+x1)*size/(2*N)), 2),
                       round(100*(1-y-y1*size/N), 2),
                       round(88*(x1-x0)*size/N, 2)],
            **({'petBehind': True} if scene == 'elephant-reach' else {}),
        }
        if scene == 'cat-side' or scene == 'rabbit-side':
            image = Image.open(AV / pet).convert('RGBA')
            name = scene.removesuffix('-side')
            angles = (2.1, -1.4) if name == 'cat' else (2.8, -.9)
            center = (198, 383) if name == 'cat' else (175, 278)
            frames = []
            for i, angle in enumerate(angles, 1):
                file = f'{scene}-reaction-{i}.webp'
                image.rotate(angle, center=center, resample=Image.Resampling.BICUBIC).save(
                    OUT / file, lossless=True, method=6)
                frames.append(f'pose/reach/{file}')
            label, reply = ('Kediyi sev', 'Mırr!') if name == 'cat' else (
                'Tavşanın burnuna dokun', 'Pıt pıt!')
            y0 = alpha.point(lambda a: 255 if a > 24 else 0).getbbox()[1]
            side_encounters[scene] = {
                'rest': pet, 'box': pet_box,
                'target': [x+x0*size/N, y+y0*size/N, (x1-x0)*size/N, (y1-y0)*size/N],
                'reaction': {'label': label, 'reply': reply, 'frames': frames},
            }
    manifest = {'skinRef': SKIN_REF, 'poses': poses, 'scenes': scenes, 'encounters': side_encounters}
    manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main(sys.argv[1:] or None)

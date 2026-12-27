#!/usr/bin/env python3
"""Ayrı ImageGen yaka ve baskı yamalarını 512 piksel gol katmanlarına ekle."""
from argparse import ArgumentParser
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

HERE = Path(__file__).resolve().parent
BOX = (60, 301, 452, 499)
CASES = (
    ("yamal", "striped_tee"), ("yildiz", "striped_tee"), ("icardi", "striped_tee"),
    ("yildiz", "football"), ("icardi", "football"),
)
# Yama çiftlerinin sınırları; her yanda düz ve sağlam şerit örneği de kalır.
STRIPES = {
    "yamal": (((208, 233, 392), (275, 304, 392)), ((211, 238, 457), (273, 303, 457))),
    "yildiz": (((185, 214, 398), (283, 315, 398)), ((184, 214, 458), (284, 315, 458))),
    "icardi": (((204, 230, 393), (280, 307, 393)),),
}
# x-açıklığı, dokuya karışmanın başladığı ve bittiği göğüs satırları.
COLLARS = {
    ("icardi", "striped_tee"): (190, 323, 372, 387),
    ("icardi", "football"): (193, 320, 382, 399),
    ("yildiz", "striped_tee"): (166, 342, 379, 390),
    ("yildiz", "football"): (166, 342, 387, 402),
}


def fade(value):
    t = max(0, min(1, value))
    return t * t * (3 - 2 * t)


def mix(a, b, w):
    return tuple(round(x + (y - x) * w) for x, y in zip(a, b))


def rgb_shift(p, delta):
    return tuple(max(0, min(255, round(value + bias))) for value, bias in zip(p, delta))


def donor(path):
    """Üretim girdisi olan kesite orantılı örnekle ve özgün yere koy."""
    raw = Image.open(path).convert("RGB")
    crop = ImageOps.fit(raw, (BOX[2] - BOX[0], BOX[3] - BOX[1]), Image.Resampling.LANCZOS)
    result = Image.new("RGB", (512, 512))
    result.paste(crop, BOX[:2])
    return result


def stripe_edge(rgb, x, y):
    """Yeşilden kreme inen baskı sınırını tek kolonda ölç."""
    def step(k):
        return sum(rgb[x, k + 1][:3]) - sum(rgb[x, k - 1][:3])
    return max(range(y - 8, y + 9), key=step)


def stripes(out, old, art, pose):
    for pair in STRIPES[pose]:
        for left, right, cy in pair:
            ends = [stripe_edge(old, x, cy) - stripe_edge(art, x, cy) for x in (left, right)]
            for x in range(left, right + 1):
                t = (x - left) / (right - left)
                dx = fade(min(x - left, right - x) / 6)
                source_edge = stripe_edge(art, x, cy)
                target_edge = source_edge + round(ends[0] * (1 - t) + ends[1] * t)
                offsets = []
                for sign in (-1, 1):
                    inner = old[x, target_edge + sign * 9][:3]
                    produced = art[x, source_edge + sign * 9]
                    offsets.append(tuple(a - b for a, b in zip(inner, produced)))
                for dy in range(-8, 9):
                    y = target_edge + dy
                    r, g, b, a = old[x, y]
                    if a == 0:
                        continue
                    weight = dx * fade((9 - abs(dy)) / 4)
                    delta = mix(*offsets, fade((dy + 2) / 4))
                    color = rgb_shift(art[x, source_edge + dy], delta)
                    out[x, y] = (*mix((r, g, b), color, weight), a)


def matte(pixel):
    r, g, b = pixel
    return 175 <= r <= 230 and 5 <= r - g <= 24 and 4 <= g - b <= 24


def collars(out, original, art, old_mask, new_mask, case):
    left, right, low, bottom = COLLARS[case]
    old = original.load()
    alpha = original.getchannel("A")
    near_edge = alpha.filter(ImageFilter.MinFilter(3)).load()
    seam_edge = alpha.filter(ImageFilter.MinFilter(5)).load()
    # Renk yalnız boyun çevresinde alınır. Ürünün alfası, beyaz omuz şeridi ve
    # kol bağlantısındaki üst boşluklar özgün katmandan kalır.
    for x in range(left, right + 1):
        dx = fade(min(x - left, right - x) / 13)
        color_bias = tuple(
            max(-7, min(7, old[x, bottom + 4][c] - art[x, bottom + 4][c]))
            for c in range(3)
        ) if old_mask else (0, 0, 0)
        if case[0] == "yildiz":
            # Açıklığın iki yanındaki üretim sapmasını yalnız yaka yaması içinde kaydet.
            shift = round(5 * fade((abs(x - 251) - 25) / 30))
        else:
            shift = 0
        for y in range(318, bottom):
            r, g, b, a = old[x, y]
            if a == 0:
                continue
            target_y = y + round(shift * (1 - fade((y - 360) / 24)))
            if (old_mask and sum(art[x, target_y]) > 300) or (not old_mask and matte(art[x, target_y])):
                # Donörün bej çalışma zemini mevcut alfa kenarından içeri girmez.
                if old_mask:
                    available = [yy for yy in range(target_y + 1, target_y + 9) if sum(art[x, yy]) < 230]
                else:
                    available = [yy for yy in range(target_y + 1, target_y + 9)
                                 if not matte(art[x, yy])]
                if not available:
                    continue
                target_y = available[0]
            current = (r, g, b)
            produced = art[x, target_y]
            if old_mask and (min(current) > 100 or min(produced) > 95):
                continue
            dy = 1 - fade((y - low) / (bottom - low))
            color = rgb_shift(produced, color_bias)
            weight = dy * dx * (0.3 * near_edge[x, y] + 0.7 * seam_edge[x, y]) / 255
            out[x, y] = (*mix(current, color, weight), a)
            if old_mask and weight:
                # Koyu dikiş ve beyaz şerit boya alamaz; yeni kumaş karışır.
                # Kendi maskesinin alfası da kayıpsız korunur.
                paint = round(255 * fade((sum(color) / 3 - 13) / 20))
                prior = old_mask[x, y]
                new_mask[x, y] = (*mix(prior[:3], (paint,) * 3, weight), prior[3])


def save(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", lossless=True, exact=True, quality=100, method=6)
    exported = Image.open(path).convert("RGBA")
    assert exported.tobytes() == image.tobytes(), path
    return exported


def composite(image, size):
    panel = Image.new("RGBA", image.size, "#daccbf")
    panel.alpha_composite(image)
    return panel.resize((size, size), Image.Resampling.LANCZOS).convert("RGB")


def painted(image, mask, color, reference):
    """Render.ts renk uygulamasını 512 piksel kıyasına taşı."""
    copy = image.copy()
    pixels = copy.load()
    red = mask.getchannel("R").load()
    for y in range(BOX[1], BOX[3]):
        for x in range(BOX[0], BOX[2]):
            r, g, b, alpha = pixels[x, y]
            weight = red[x, y] / 255
            if not alpha or not weight:
                continue
            light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / reference
            dyed = tuple(min(255, c * light) for c in color)
            pixels[x, y] = (*mix((r, g, b), dyed, weight), alpha)
    return copy


def previews(folder, comparisons, dyes):
    folder.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (520, 130 * len(comparisons)), "#daccbf")
    detail = Image.new("RGB", (784, 198 * len(comparisons)), "#daccbf")
    for i, (before, after) in enumerate(comparisons):
        for j, frame in enumerate((before, after)):
            sheet.paste(composite(frame, 260).crop((0, 130, 260, 260)), (j * 260, i * 130))
            detail.paste(composite(frame, 512).crop(BOX), (j * 392, i * 198))
    sheet.save(folder / "karsilastirma-260.png")
    detail.save(folder / "karsilastirma-512.png")

    painted_sheet = Image.new("RGB", (784, 198 * 3 * len(dyes)), "#daccbf")
    for i, (reference, frames) in enumerate(dyes):
        for j, color in enumerate(((54, 134, 224), (236, 88, 93), (242, 207, 113))):
            for k, (frame, mask) in enumerate(frames):
                tile = composite(painted(frame, mask, color, reference), 512).crop(BOX)
                painted_sheet.paste(tile, (k * 392, (i * 3 + j) * 198))
    painted_sheet.save(folder / "boyali-karsilastirma-512.png")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--onizleme", type=Path)
    args = parser.parse_args()
    comparisons = []
    dyes = []
    for pose, kind in CASES:
        folder = HERE / "original" / pose
        original = Image.open(folder / f"{kind}.webp").convert("RGBA")
        image = original.copy()
        art = donor(HERE / "imagegen" / f"{pose}-{kind}.png")
        if kind == "football":
            original_mask = Image.open(folder / "football_mask.webp").convert("RGBA")
            mask = original_mask.copy()
        else:
            original_mask = mask = None
        if kind == "striped_tee":
            stripes(image.load(), original.load(), art.load(), pose)
        if (pose, kind) in COLLARS:
            collars(image.load(), original, art.load(),
                    original_mask.load() if original_mask else None,
                    mask.load() if mask else None, (pose, kind))
        dest = args.out / "public" / "av" / "goal" / pose / "clothes"
        output = save(image, dest / f"{kind}.webp")
        assert output.getchannel("A").tobytes() == original.getchannel("A").tobytes()
        changed = [(x, y) for y in range(512) for x in range(512)
                   if original.getpixel((x, y)) != output.getpixel((x, y))]
        assert changed and all(165 <= x <= 342 and 318 <= y <= 480 for x, y in changed)
        if mask:
            written_mask = save(mask, dest / "football_mask.webp")
            assert written_mask.getchannel("A").tobytes() == original_mask.getchannel("A").tobytes()
            assert all(original.getpixel((x, y))[3] > 0
                       and min(original.getpixel((x, y))[:3]) <= 100
                       and 165 <= x <= 342 and 318 <= y <= 402
                       for y in range(512) for x in range(512)
                       if original_mask.getpixel((x, y)) != written_mask.getpixel((x, y)))
            if args.onizleme:
                reference = 49.33 if pose == "icardi" else 48.63
                dyes.append((reference, ((original, original_mask), (output, written_mask))))
        comparisons.append((original, output))
        print(f"{pose}/{kind}: {len(changed)} RGB pikseli değişti, alfa birebir")
    if args.onizleme:
        previews(args.onizleme, comparisons, dyes)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""ImageGen avuçlarını özgün çapraz kol katmanına ekle.

Kullanım ve doğrulama komutu README.md dosyasında.
"""

import argparse
from collections import deque
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ORIGINAL = HERE / "arms-asli.webp"
SIZE = 512
JOIN_START = 337
PRESERVE_FROM = 354


def shifted_hands(source):
    """Çizimi en-boy oranını koruyarak küçült ve sol avucu 7 piksel kaydır."""
    if source.width != source.height:
        raise ValueError("ImageGen kaynağı kare tuval olmalı")
    if source.getchannel("A").getextrema()[0] != 0:
        raise ValueError("ImageGen kaynağında saydamlık bulunamadı")
    source = source.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", (SIZE, PRESERVE_FROM))
    for left, right, shift in ((0, 249, 7), (256, SIZE, 0)):
        patch = source.crop((left, 0, right, PRESERVE_FROM))
        # Avuçla bağlantısı olmayan, saydam zemindeki çok düşük alfaları ayıkla.
        alpha = patch.getchannel("A")
        weak = alpha.point(lambda n: 255 if n >= 6 else 0)
        width = patch.width
        ys = PRESERVE_FROM - 1
        start = max(range(width), key=lambda x: alpha.getpixel((x, ys)))
        visited = {(start, ys)}
        todo = deque(visited)
        while todo:
            x, y = todo.popleft()
            for px, py in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                point = (px, py)
                if point in visited or not (0 <= px < width and 0 <= py < PRESERVE_FROM):
                    continue
                if weak.getpixel(point) == 0:
                    continue
                visited.add(point)
                todo.append(point)
        clean = Image.new("L", patch.size)
        for p in visited:
            clean.putpixel(p, alpha.getpixel(p))
        gray = patch.convert("L")
        patch = Image.merge("RGBA", (gray, gray, gray, clean))
        result.paste(patch, (left + shift, 0))
    return result


def contour(pixels, y, start, stop):
    """Yarı saydam iki sınırın arasındaki kesintisiz bileği bul."""
    solid = [x for x in range(start, stop) if pixels[x, y][3] >= 128]
    if not solid or len(solid) != solid[-1] - solid[0] + 1:
        raise ValueError(f"Beklenen bilek kenarı bulunamadı (satır {y})")
    left, right = solid[0], solid[-1]
    edges = []
    for x, outer in ((left, left - 1), (right, right + 1)):
        inner_alpha = pixels[x, y][3]
        outer_alpha = pixels[outer, y][3]
        edges.append(x + (outer - x) * (inner_alpha - 127.5) / (inner_alpha - outer_alpha))
    return edges


def smoothstep(weight):
    return weight * weight * (3 - 2 * weight)


def curved_edge(weight, first, last, entering, leaving):
    """İki konturu, birleşim sınırlarındaki teğetleri koruyarak bağla."""
    blend = smoothstep(weight)
    return ((1 - blend) * first + blend * last
            + weight * (1 - weight) * ((1 - weight) * entering - weight * leaving))


def sample(pixels, y, x):
    left = int(x)
    weight = x - left
    gray_0, _, _, alpha_0 = pixels[left, y]
    gray_1, _, _, alpha_1 = pixels[left + 1, y]
    opacity = alpha_0 * (1 - weight) + alpha_1 * weight
    premultiplied = gray_0 * alpha_0 * (1 - weight) + gray_1 * alpha_1 * weight
    return premultiplied, opacity


def attach_hands(original, hands):
    result = original.copy()
    result.paste(hands.crop((0, 0, SIZE, JOIN_START)))
    old, new, out = original.load(), hands.load(), result.load()
    for start, stop, seam_start in ((64, 240, JOIN_START), (280, 448, 340)):
        seam_end = PRESERVE_FROM - 1
        seam_height = seam_end - seam_start
        first = contour(new, seam_start, start, stop)
        first_near = contour(new, seam_start - 4, start, stop)
        last = contour(old, seam_end, start, stop)
        last_near = contour(old, seam_end + 4, start, stop)
        if seam_start > JOIN_START:
            region = (start, JOIN_START, stop, seam_start)
            result.paste(hands.crop(region), region[:2])

        for y in range(seam_start, PRESERVE_FROM):
            position = (y - seam_start) / seam_height
            weight = smoothstep(position)
            old_left, old_right = contour(old, y, start, stop)
            new_left, new_right = contour(new, y, start, stop)
            edges = [
                curved_edge(position, first[i], last[i],
                            (first[i] - first_near[i]) * seam_height / 4,
                            (last_near[i] - last[i]) * seam_height / 4)
                for i in range(2)
            ]
            old_edges = (old_left, old_right)
            new_edges = (new_left, new_right)
            for x in range(int(min(old_left, new_left, edges[0])) - 3,
                           int(max(old_right, new_right, edges[1])) + 4):
                edge = int(x > sum(edges) / 2)
                # Yalnız ek yeri kenarlarında örnekle. Orta avuç ve kolun altı korunur.
                distance = abs(x - edges[edge])
                influence = max(0, 1 - distance / 9)
                current = x + (new_edges[edge] - edges[edge]) * influence
                previous = x + (old_edges[edge] - edges[edge]) * influence
                gray_0, alpha_0 = sample(new, y, current)
                gray_1, alpha_1 = sample(old, y, previous)
                alpha = alpha_0 * (1 - weight) + alpha_1 * weight
                gray = round((gray_0 * (1 - weight) + gray_1 * weight) / alpha) if alpha else 0
                out[x, y] = (gray, gray, gray, round(alpha))
    return result


def transparent_holes(image, x0, x1):
    alpha = image.getchannel("A").crop((x0, 220, x1, JOIN_START))
    w, h = alpha.size
    remaining = {(x, y) for y in range(h) for x in range(w) if alpha.getpixel((x, y)) < 128}
    holes = []
    while remaining:
        start = remaining.pop()
        todo = deque([start])
        area = 0
        touches_edge = False
        while todo:
            x, y = todo.popleft()
            area += 1
            touches_edge |= x in (0, w - 1) or y in (0, h - 1)
            for point in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if point in remaining:
                    remaining.remove(point)
                    todo.append(point)
        if not touches_edge and area >= 20:
            holes.append(area)
    return holes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="Yazılacak aday WebP")
    parser.add_argument("--onizleme", action="store_true", help="Adayın yanında iki karşılaştırma yaz")
    args = parser.parse_args()
    original = Image.open(ORIGINAL).convert("RGBA")
    source = Image.open(HERE / "imagegen-kaynak.png").convert("RGBA")
    assert original.size == (SIZE, SIZE)
    result = attach_hands(original, shifted_hands(source))
    output = args.out
    output.parent.mkdir(parents=True, exist_ok=True)
    result.save(output, "WEBP", lossless=True, quality=100, method=6, exact=True)

    saved = Image.open(output).convert("RGBA")
    unchanged = (0, PRESERVE_FROM, SIZE, SIZE)
    assert saved.crop(unchanged).tobytes() == original.crop(unchanged).tobytes()
    assert saved.size == original.size and saved.mode == "RGBA"
    assert saved.getchannel("A").crop((0, 0, SIZE, 230)).getbbox() is None
    holes = transparent_holes(saved, 60, 240)
    assert len(holes) == 1, holes
    assert transparent_holes(saved, 280, 448) == []
    assert saved.getpixel((121, 302))[3] == 0  # Halka merkezindeki gerçek saydamlık.
    for size in (512, 260) if args.onizleme else ():
        preview = Image.new("RGBA", (SIZE * 2, SIZE), "#71899a")
        preview.alpha_composite(original)
        preview.alpha_composite(saved, (SIZE, 0))
        preview.resize((2 * size, size), Image.Resampling.LANCZOS).convert("RGB").save(
            output.parent / f"karsilastirma-{size}.png"
        )
    print(f"{output.name}: 512x512, {holes[0]} piksellik halka, y>={PRESERVE_FROM} birebir aynı")


if __name__ == "__main__":
    main()

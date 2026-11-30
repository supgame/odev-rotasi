"""Mevcut çizimlerden v2 kucak pozunun hayvan katmanlarını kesip yerleştirir."""

from pathlib import Path

from PIL import Image, ImageDraw

POSE = Path(__file__).resolve().parents[3] / 'public/av/pose'
SIZE = 512

# Noktalar 512 px kaynak koordinatlarında. El ve gövde maskenin dışında
# kalır; kesilen alt kenarlar v2 pozunun öndeki ellerinin altında kalır.
ANIMALS = {
    'cat': (
        'cat-cradle.webp', .91, (279, 445), (268, 478),
        [(275, 280), (284, 274), (295, 268), (307, 260), (316, 255),
         (329, 236), (341, 227), (352, 226), (359, 233), (367, 258),
         (385, 249), (400, 242), (411, 243), (418, 250), (417, 271),
         (412, 293), (405, 314), (392, 329), (384, 338), (357, 335),
         (337, 339), (318, 352), (313, 362), (320, 381), (342, 395),
         (349, 412), (315, 423), (283, 427), (246, 442), (204, 452),
         (172, 450), (154, 437), (147, 413), (152, 390), (165, 378),
         (187, 370), (201, 370), (219, 357), (245, 350), (272, 349),
         (278, 335), (272, 323), (270, 311), (267, 299), (273, 293)],
    ),
    'dog': (
        'dog-cradle.webp', .95, (318, 417), (277, 482),
        [(310, 236), (329, 224), (354, 220), (381, 227), (397, 240),
         (410, 258), (419, 284), (426, 302), (433, 322), (433, 337),
         (425, 348), (411, 358), (395, 362), (383, 360), (371, 366),
         (362, 371), (335, 381), (317, 394), (278, 413), (249, 420),
         (226, 421), (203, 416), (199, 407), (204, 394), (204, 378),
         (209, 361), (214, 356), (216, 365), (222, 349), (231, 342),
         (239, 339), (235, 350), (235, 359), (241, 370), (250, 360),
         (259, 353), (267, 349), (271, 341), (280, 333), (290, 328),
         (299, 323), (284, 323), (274, 319), (267, 309), (265, 291),
         (270, 270), (280, 257), (295, 250)],
    ),
    'chick': (
        'hero/chick-hug-pet.webp', .47, (246, 392), (268, 465),
        [(43, 168), (64, 144), (80, 108), (102, 82), (137, 63),
         (188, 52), (231, 65), (269, 97), (283, 133), (292, 173),
         (328, 173), (367, 187), (403, 206), (433, 230), (445, 268),
         (448, 311), (435, 349), (415, 381), (405, 396), (389, 379),
         (349, 365), (331, 362), (333, 378), (349, 396), (345, 408),
         (312, 411), (273, 405), (270, 363), (260, 350), (215, 352),
         (193, 346), (173, 320), (152, 306), (121, 327), (87, 330),
         (70, 308), (68, 282), (83, 257), (66, 235), (53, 211)],
    ),
}


def main():
    for animal, (source, scale, origin, target, outline) in ANIMALS.items():
        art = Image.open(POSE / source).convert('RGBA')
        width, height = art.size
        mask = Image.new('L', (width * 2, height * 2))
        ImageDraw.Draw(mask).polygon(
            [(round(x * width / 256), round(y * height / 256)) for x, y in outline],
            fill=255,
        )
        cutout = Image.new('RGBA', art.size)
        cutout.paste(art, mask=mask.resize(art.size, Image.Resampling.LANCZOS))
        transform = (
            width / SIZE / scale, 0, (origin[0] - target[0] / scale) * width / SIZE,
            0, height / SIZE / scale, (origin[1] - target[1] / scale) * height / SIZE,
        )
        cutout.transform((SIZE, SIZE), Image.Transform.AFFINE, transform, Image.Resampling.BICUBIC).save(
            POSE / 'v2' / f'cradle-{animal}-pet.webp', lossless=True, method=6,
        )


if __name__ == '__main__':
    main()

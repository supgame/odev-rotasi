#!/usr/bin/env python3
"""Gol sevinçleri sunum paftası.

Girdi : pozlar.png  (kare, 2x2 eşit avatar paftası, beyaz fon)
Çıktı : gol_sevincleri.png (800 px genişlik, 2x2 fiyatlı kart)

Hücre sırası (soldan sağa, yukarıdan aşağıya):
  1 Icardi 10 · 2 Kenan Yıldız 15 · 3 Lamine Yamal 15 · 4 Trossard 10

Yıldız ikonu: aynı klasörde yildiz.png varsa o kullanılır, yoksa çizilir.
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "pozlar.png")
OUT = os.path.join(HERE, "gol_sevincleri.png")
STAR_PNG = os.path.join(HERE, "yildiz.png")

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/google-noto/NotoSans-Bold.ttf",
]

WIDTH = 800
MARGIN = 30
GAP = 20
CELL = 360            # beyaz alan
STRIP_H = 94          # koyu yeşil isim/fiyat şeridi
TITLE_H = 78
BOTTOM = 24

BG = (14, 74, 42)         # dış zemin koyu yeşil
STRIP = (10, 56, 32)      # şerit koyu yeşil
WHITE = (255, 255, 255)
NAME_CLR = (245, 250, 245)
GOLD = (255, 201, 40)
TITLE_CLR = (255, 255, 255)

ITEMS = [
    ("Icardi", 10),
    ("Kenan Yıldız", 15),
    ("Lamine Yamal", 15),
    ("Trossard", 10),
]


def load_font(size):
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    sys.exit("DejaVu Sans Bold bulunamadı; FONT_CANDIDATES listesini düzelt.")


def fit_text(draw, text, max_w, start_size):
    size = start_size
    while size > 14:
        f = load_font(size)
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return load_font(14)


def cell_image(src, col, row):
    """2x2 ızgaradan bir hücreyi kırpıp 360x360 beyaz alana sığdırır."""
    w, h = src.size
    cw, ch = w // 2, h // 2
    crop = src.crop((col * cw, row * ch, col * cw + cw, row * ch + ch)).convert("RGB")
    crop.thumbnail((CELL, CELL), Image.LANCZOS)
    canvas = Image.new("RGB", (CELL, CELL), WHITE)
    canvas.paste(crop, ((CELL - crop.width) // 2, (CELL - crop.height) // 2))
    return canvas


def star_icon(size):
    if os.path.exists(STAR_PNG):
        st = Image.open(STAR_PNG).convert("RGBA")
        st.thumbnail((size, size), Image.LANCZOS)
        return st
    # Yedek: çizilmiş beş köşeli yıldız
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = s / 2
    outer, inner = s / 2 * 0.96, s / 2 * 0.42
    pts = []
    for i in range(10):
        r = outer if i % 2 == 0 else inner
        a = -math.pi / 2 + i * math.pi / 5
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d.polygon(pts, fill=GOLD + (255,))
    return img.resize((size, size), Image.LANCZOS)


def main():
    src = Image.open(SRC).convert("RGB")
    if src.width != src.height:
        print(f"uyarı: girdi kare değil ({src.width}x{src.height}); 2x2 bölme yine de yapılır")

    title_font = fit_text(ImageDraw.Draw(Image.new("RGB", (1, 1))), "Gol Sevinçleri", WIDTH - 2 * MARGIN, 40)
    card_h = CELL + STRIP_H
    height = TITLE_H + 2 * card_h + GAP + BOTTOM
    canvas = Image.new("RGB", (WIDTH, height), BG)
    d = ImageDraw.Draw(canvas)

    # Başlık (kompakt, ortalı)
    tw = d.textlength("Gol Sevinçleri", font=title_font)
    d.text(((WIDTH - tw) / 2, (TITLE_H - title_font.size) / 2 - 4),
           "Gol Sevinçleri", font=title_font, fill=TITLE_CLR)

    total_w = 2 * CELL + GAP
    x0 = (WIDTH - total_w) // 2
    star_size = 30

    for idx, (name, price) in enumerate(ITEMS):
        col, row = idx % 2, idx // 2
        x = x0 + col * (CELL + GAP)
        y = TITLE_H + row * (card_h + GAP)

        canvas.paste(cell_image(src, col, row), (x, y))
        d.rectangle([x, y + CELL, x + CELL - 1, y + card_h - 1], fill=STRIP)

        # İsim: şeridin üst yarısı, ortalı
        nf = fit_text(d, name, CELL - 24, 28)
        nw = d.textlength(name, font=nf)
        d.text((x + (CELL - nw) / 2, y + CELL + 8), name, font=nf, fill=NAME_CLR)

        # Fiyat: altın yıldız + sayı, şeridin alt yarısı, ortalı
        pf = load_font(26)
        ptxt = str(price)
        pw = d.textlength(ptxt, font=pf)
        gap = 8
        block_w = star_size + gap + pw
        bx = x + (CELL - block_w) / 2
        by = y + CELL + STRIP_H - star_size - 8
        star = star_icon(star_size)
        canvas.paste(star, (int(bx), int(by)), star)
        d.text((bx + star_size + gap, by + (star_size - pf.size) / 2 - 2),
               ptxt, font=pf, fill=GOLD)

    canvas.save(OUT, optimize=True)
    print(f"yazıldı: {OUT} ({canvas.width}x{canvas.height})")


if __name__ == "__main__":
    main()

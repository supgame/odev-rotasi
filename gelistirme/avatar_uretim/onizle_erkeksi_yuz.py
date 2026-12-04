"""Render the full 128px male-face asset matrix from packaged avatar layers."""
import argparse
import json
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from paketle import PUBLIC, tint

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "kaynak/onizleme_erkeksi_yuz.png"
SIZE = 128
SHAPES = ("oval", "round", "long", "square", "heart", "wide")
SKINS = (("skin_light", "Açık"), ("skin_dark", "Koyu"))
GLASSES = ((None, "Gözlüksüz"), ("sunglasses", "Güneş"), ("round", "Yuvarlak"))
PARTS = (
    ("eshape_sharp", "Keskin göz", "eyes", "features/eshape_sharp.webp"),
    ("eshape_bold", "Cesur göz", "eyes", "features/eshape_bold.webp"),
    ("eshape_small", "Küçük gülen göz", "eyes", "features/eshape_small.webp"),
    ("eshape_plain_gentle", "Sade yumuşak göz", "eyes", "features/eshape_plain_gentle.webp"),
    ("eshape_plain_sparkle", "Sade iri göz", "eyes", "features/eshape_plain_sparkle.webp"),
    ("eshape_plain_upturned", "Sade çekik göz", "eyes", "features/eshape_plain_upturned.webp"),
    ("brow_angled", "Kararlı kaş", "brows", "features/brow_angled.webp"),
    ("brow_thick_flat", "Gür düz kaş", "brows", "features/brow_thick_flat.webp"),
    ("brow_scar", "Çizikli kaş", "brows", "features/brow_scar.webp"),
    ("mouth_grin", "Yan sırıtış", "mouth", "mouths/mouth_grin.webp"),
    ("mouth_confident", "Kendinden emin", "mouth", "mouths/mouth_confident.webp"),
    ("cheek_bandaid", "Yara bandı", "cheek", "cheeks/cheek_bandaid.webp"),
    ("cheek_dirt", "Toz lekesi", "cheek", "cheeks/cheek_dirt.webp"),
)
BG = "#eadfcd"
INK = "#38271f"
RESAMPLE = Image.Resampling.LANCZOS


def read(path):
    return json.loads(path.read_text())


@lru_cache(maxsize=128)
def image(path):
    with Image.open(PUBLIC / path) as sprite:
        return sprite.convert("RGBA")


def tinted(path, mask, ref, color):
    layer = image(path)
    return tint(layer, image(mask).getchannel("R"), ref, color) if mask else layer


class Preview:
    def __init__(self):
        self.manifest = read(PUBLIC / "manifest.json")
        self.refs = read(PUBLIC / "features/refs.json")
        self.colors = {key: value["hex"] for key, value in self.manifest["palette"].items()}
        self.glasses = self.manifest["slots"]["glasses"]["items"]
        self.round_glasses = next(item for item in self.glasses if item["layer"] == "glasses/round.webp")
        self.sun_glasses = next(item for item in self.glasses if item["layer"] == "glasses/sunglasses.webp")

    def face(self, shape, skin):
        color = self.colors[skin]
        layer = tinted(self.manifest["variants"]["base"].format(shape=shape),
                       self.manifest["variants"]["mask"].format(shape=shape),
                       self.manifest["base"]["skinRef"], color)
        return layer

    def clear(self, canvas, feature, skin):
        raw = image(f"features/clear_{feature}.webp")
        ref = self.manifest["base"]["skinRef"]
        canvas.alpha_composite(tint(raw, Image.new("L", raw.size, 255), ref, self.colors[skin]))

    def part(self, canvas, kind, path, skin):
        layer = image(path)
        if kind in ("eyes", "brows", "mouth"):
            self.clear(canvas, "eyes_soft" if kind == "eyes" else kind, skin)
        canvas.alpha_composite(layer)

    def glasses_layer(self, canvas, kind):
        if kind is None:
            return
        item = self.sun_glasses if kind == "sunglasses" else self.round_glasses
        layer = tinted(item["layer"], item.get("mask"), item.get("ref"), item.get("color"))
        canvas.alpha_composite(layer)

    def render(self, shape, skin, glasses, part):
        canvas = self.face(shape, skin)
        self.part(canvas, part[2], part[3], skin)
        self.glasses_layer(canvas, glasses)
        return canvas.resize((SIZE, SIZE), RESAMPLE)

    def motion(self):
        rows = []
        states = (("Kırpma", "closed"), ("Sola bakış", "left"), ("Sağa bakış", "right"))
        eye_styles = ("sharp", "bold", "small", "plain_gentle", "plain_sparkle", "plain_upturned")
        skin = "skin_light"
        for style in eye_styles:
            for label, state in states:
                canvas = self.face("oval", skin)
                self.clear(canvas, "eyes_soft", skin)
                if state == "closed":
                    canvas.alpha_composite(image(f"features/eshape_{style}_closed.webp"))
                else:
                    canvas.alpha_composite(image(f"features/eshape_{style}_empty.webp"))
                    eye_open = image(f"features/eshape_{style}_open.webp").getchannel("A")
                    iris = image(f"features/eshape_{style}_iris.webp").copy()
                    dx = -3 if state == "left" else 3
                    iris = iris.transform(iris.size, Image.Transform.AFFINE,
                                          (1, 0, -dx, 0, 1, 0), Image.Resampling.BICUBIC)
                    alpha = Image.composite(iris.getchannel("A"), Image.new("L", iris.size), eye_open)
                    iris.putalpha(alpha)
                    canvas.alpha_composite(iris)
                rows.append((style, label, canvas.resize((SIZE, SIZE), RESAMPLE)))
        return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    preview = Preview()
    width = 2580
    panel_h = 320
    header_h = 45
    footer_h = 210
    sheet = Image.new("RGBA", (width, header_h + len(PARTS) * panel_h + footer_h), BG)
    draw = ImageDraw.Draw(sheet)
    font_path = "/usr/share/fonts/google-noto-vf/NotoSans[wght].ttf"
    title = ImageFont.truetype(font_path, 19)
    label = ImageFont.truetype(font_path, 12)
    tiny = ImageFont.truetype(font_path, 10)
    draw.text((12, 10), "Erkeksi yüz parçaları · 128 px · her şekil, ten ve gözlük", font=title, fill=INK)
    for row, part in enumerate(PARTS):
        top = header_h + row * panel_h
        draw.text((12, top + 7), part[1], font=label, fill=INK)
        for shape_idx, shape in enumerate(SHAPES):
            for glass_idx, (glass, glass_name) in enumerate(GLASSES):
                index = shape_idx * len(GLASSES) + glass_idx
                x = 115 + index * 135
                draw.text((x, top + 7), f"{shape} · {glass_name}", font=tiny, fill=INK)
                for skin_idx, (skin, skin_name) in enumerate(SKINS):
                    y = top + 27 + skin_idx * 145
                    sample = preview.render(shape, skin, glass, part)
                    sheet.alpha_composite(sample, (x, y))
                    draw.text((x, y + SIZE + 1), skin_name, font=tiny, fill=INK)
    motion_top = header_h + len(PARTS) * panel_h + 8
    draw.text((12, motion_top), "Göz hareket kontrolü · kırpma ve iris kayması", font=label, fill=INK)
    motion_styles = {"sharp": "Keskin", "bold": "Cesur", "small": "Küçük",
                     "plain_gentle": "Yumuşak", "plain_sparkle": "İri", "plain_upturned": "Çekik"}
    for idx, (style, state, sample) in enumerate(preview.motion()):
        x = 12 + idx * 135
        y = motion_top + 26
        sheet.alpha_composite(sample, (x, y))
        draw.text((x, y + SIZE + 2), f"{motion_styles[style]} · {state}", font=tiny, fill=INK)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(args.out, optimize=True)
    print(f"wrote {args.out} ({sheet.width}x{sheet.height})")


if __name__ == "__main__":
    main()

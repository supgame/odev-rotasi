#!/usr/bin/env python3
"""Saç partisi 2 için manifestteki katmanlardan kontakt kâğıdı üretir.

Kullanım: gelistirme/.venv/bin/python gelistirme/avatar_uretim/onizle_sac2.py
"""
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from paketle import HAIRSTYLES_SAC2

ROOT = Path(__file__).resolve().parents[2]
AV = ROOT / "public" / "av"
OUT = Path(__file__).resolve().parent / "kaynak" / "onizleme_sac2.png"
N = 512
BG = "#f4efe9"
INK = "#362a25"
STYLES = [f"hair_{stem}" for stem in HAIRSTYLES_SAC2]
HATS = [("yok", None), ("kep", "cap"), ("bere", "pom"), ("taç", "crown"), ("kovboy", "cowboy")]
SKINS = [("açık", "skin_light"), ("koyu", "skin_dark")]
SHAPES = [("oval", "oval"), ("geniş", "wide")]
COLOR_IDS = ["hcolor_black", "hcolor_dark_brown", "hcolor_blonde", "hcolor_red"]


def rgba(path):
    return Image.open(AV / path).convert("RGBA").resize((N, N), Image.Resampling.LANCZOS)


@lru_cache(maxsize=128)
def dye(src, mask, ref, color):
    im = rgba(src)
    if not mask or not color:
        return im
    m = Image.open(AV / mask).convert("L").resize((N, N), Image.Resampling.LANCZOS)
    # Keep the source luminance and replace its neutral hair color with the catalog dye.
    pixels = np.asarray(im, dtype=np.float32)
    mp = np.asarray(m, dtype=np.float32)[..., None] / 255
    rgb = np.frombuffer(bytes.fromhex(color), dtype=np.uint8).astype(np.float32)
    lum = (0.2126*pixels[..., 0] + 0.7152*pixels[..., 1] + 0.0722*pixels[..., 2])[..., None] / max(ref, 1)
    pixels[..., :3] = pixels[..., :3] * (1-mp) + np.minimum(255, rgb * lum) * mp
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8), "RGBA")


def part(item, key, color=None):
    src = item.get("layers", {}).get(key)
    if not src:
        return None
    return dye(src, item.get("mask", {}).get(key), item.get("ref", {}).get(key, 128), color)


def placed(im, place):
    if not place:
        return im
    scale = place.get("scale", 1); scale_y = place.get("scaleY", scale)
    w, h = round(N*scale), round(N*scale_y)
    resized = im.resize((w, h), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (N, N))
    out.alpha_composite(resized, (round((N-w)/2 + place.get("dx", 0)), round((N-h)/2 + place.get("dy", 0))))
    return out


def avatar(base, hair, hcolor, hat, variants, shape, skin_color, shirt):
    canvas = Image.new("RGBA", (N, N))
    hat_fit = hat["fit"] if hat else {}
    hair_fit = hair["fit"]
    tuck = hair_fit.get(hat_fit.get("kind")) == "tuck"
    keep = None
    if tuck:
        cut = placed(rgba(hat_fit["cut"]), hat_fit.get("place"))
        keep = 1 - np.asarray(cut.getchannel("A"), dtype=np.float32) / 255

    def hair_part(key):
        layer = part(hair, key + "UnderHat", hcolor) if tuck and hair_fit.get("useUnderHat") else None
        if layer is None:
            layer = part(hair, key, hcolor)
        if layer is not None and keep is not None:
            layer = layer.copy()
            alpha = np.asarray(layer.getchannel("A"), dtype=np.float32)
            layer.putalpha(Image.fromarray(np.rint(alpha * keep).astype(np.uint8)))
        return layer

    for key in ("back", "fill"):
        layer = hair_part(key)
        if layer is not None:
            canvas.alpha_composite(layer)
    canvas.alpha_composite(base)
    canvas.alpha_composite(dye(shirt["layer"], shirt.get("mask"), shirt.get("ref", 128), "8aa6c8"))
    front = hair_part("front")
    ear = None
    if hair["id"] not in {"hair_half_up", "hair_curly_long"}:
        ear_src = variants["ears"]["layer"].replace("{ears}", "small").replace("{shape}", shape)
        ear_mask = variants["ears"]["mask"].replace("{ears}", "small").replace("{shape}", shape)
        ear = dye(ear_src, ear_mask, variants["ears"]["ref"], skin_color)
    if ear is not None and hair["id"] == "hair_wavy_medium":
        canvas.alpha_composite(ear)
    if front is not None:
        canvas.alpha_composite(front)
    if ear is not None and hair["id"] != "hair_wavy_medium":
        canvas.alpha_composite(ear)
    if hat:
        # Hat catalog artwork is neutral; apply its tint like the UI renderer.
        cap = dye(hat["layer"], hat.get("mask"), hat.get("ref", 128), hat.get("color"))
        cap = placed(cap, hat_fit.get("place"))
        canvas.alpha_composite(cap)
    return canvas


def tile(sheet, image, xy, size):
    thumb = image.resize((size, size), Image.Resampling.LANCZOS)
    sheet.paste(thumb, xy, thumb.getchannel("A"))


def main():
    manifest = json.loads((AV / "manifest.json").read_text(encoding="utf-8"))
    slots = manifest["slots"]
    hairs = {x["id"]: x for x in slots["hair"]["items"]}
    skins = {x["id"]: x for x in slots["skin"]["items"]}
    colors = {x["id"]: x for x in slots["hcolor"]["items"]}
    hats = {x["layer"].split("/")[-1].removesuffix(".webp"): x for x in slots["hat"]["items"]}
    shirt = next(x for x in slots["clothes"]["items"] if x["id"] == "clothes_tshirt")
    base = manifest["base"]
    variants = manifest["variants"]
    W, cell, row_h, top = 10*142+12, 142, 468, 52
    sheet = Image.new("RGB", (W, top + len(STYLES)*row_h), BG)
    d = ImageDraw.Draw(sheet)
    title = ImageFont.truetype("NotoSans-Regular.ttf", 20)
    label = ImageFont.truetype("NotoSans-Regular.ttf", 12)
    d.text((12, 10), "Saç partisi 2 · saç × ten × şapka × yüz biçimi · 128 px", font=title, fill=INK)
    for si, sid in enumerate(STYLES):
        hair = hairs.get(sid)
        if hair is None or not hair.get("layers", {}).get("front"):
            raise SystemExit(f"Manifestte saç katmanı hazır değil: {sid}")
        y = top + si*row_h
        d.text((10, y+4), hair["name"], font=label, fill=INK)
        n = 0
        for skin_name, skin_id in SKINS:
            sk = skins[skin_id]
            for hat_name, hat_key in HATS:
                hat = hats.get(hat_key) if hat_key else None
                for shape_name, shape in SHAPES:
                    base_src = variants["base"].replace("{shape}", shape)
                    mask_src = variants["mask"].replace("{shape}", shape)
                    base_im = dye(base_src, mask_src, base["skinRef"], sk["color"])
                    im = avatar(base_im, hair, colors["hcolor_dark_brown"]["color"], hat,
                                variants, shape, sk["color"], shirt)
                    x = 4 + (n % 10)*cell
                    yy = y + 22 + (n // 10)*150
                    tile(sheet, im, (x, yy), 128)
                    d.text((x, yy+130), f"{skin_name} · {hat_name} · {shape_name}", font=label, fill=INK)
                    n += 1
        # Four-color strip at 96px per style, following the 20 comparison cells.
        d.text((10, y+330), "Renkler · 96 px", font=label, fill=INK)
        for ci, color_id in enumerate(COLOR_IDS):
            light = skins["skin_light"]
            base_im = dye(variants["base"].replace("{shape}", "oval"),
                          variants["mask"].replace("{shape}", "oval"), base["skinRef"], light["color"])
            im = avatar(base_im, hair, colors[color_id]["color"], None, variants, "oval", light["color"], shirt)
            x = 4 + ci*100
            tile(sheet, im, (x, y+345), 96)
            d.text((x, y+441), colors[color_id]["name"], font=label, fill=INK)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT, optimize=True)
    print(OUT)


if __name__ == "__main__":
    main()

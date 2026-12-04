#!/usr/bin/env python3
"""Şapka partisi 2 için manifest ve head.ts kurallarını kullanan kontakt kâğıdı."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from onizle_sac2 import AV, BG, INK, N, dye, rgba, tile
from sapka2_katalog import HATS

OUT = Path(__file__).resolve().parent / "kaynak" / "onizleme_sapka2.png"
HAIR_IDS = ["hair_short", "hair_buzz", "hair_afro", "hair_curly_long",
            "hair_half_up", "hair_mohawk", "hair_headscarf", "hair_pigtails"]
SKINS = [("açık", "skin_light"), ("koyu", "skin_dark")]
SHAPES = [("oval", "oval"), ("geniş", "wide")]
SQUASH_ANCHOR = 260
SQUASH_MIN = 0.55
SQUASH_MARGIN = 6
PROFILE_STEP = 8


def transform(im, place=None, scale_y=None, dy_extra=0):
    place = place or {}
    sx = place.get("scale", 1)
    sy = scale_y if scale_y is not None else place.get("scaleY", sx)
    width, height = round(N*sx), round(N*sy)
    moved = im.resize((width, height), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (N, N))
    dx = round((N-width)/2 + place.get("dx", 0))
    dy = round((N-height)/2 + place.get("dy", 0) + dy_extra)
    out.alpha_composite(moved, (dx, dy))
    return out


def fit_scale(hair_fit, hat_fit):
    profile = hat_fit["top"]
    cols = [(i, top) for i, top in enumerate(profile) if top < N]
    if not cols:
        return 1
    left, right = cols[0][0], cols[-1][0]
    width = right - left
    place = hat_fit.get("place", {})
    scale = place.get("scale", 1)
    dx, dy = place.get("dx", 0), place.get("dy", 0)
    factor = 1
    for index, hair_top in enumerate(hair_fit["top"]):
        if hair_top >= SQUASH_ANCHOR:
            continue
        x = (index + 0.5) * PROFILE_STEP
        hat_index = int((N/2 + (x - N/2 - dx) / scale) // PROFILE_STEP)
        if hat_index < left + width*0.2 or hat_index > right - width*0.2:
            continue
        hat_top = N/2 + (profile[hat_index] - N/2)*scale + dy
        factor = min(factor, (SQUASH_ANCHOR - hat_top - SQUASH_MARGIN) / (SQUASH_ANCHOR - hair_top))
    return max(hair_fit.get("minSquash", SQUASH_MIN), min(1, factor))


def hat_avatar(base, hair, hat, variants, shape, skin_color, hair_color):
    hat_fit = hat.get("fit", {})
    hair_fit = hair.get("fit", {})
    kind = hat_fit.get("kind")
    mode = hair_fit.get(kind) if kind else None
    use_cut = mode == "tuck" and bool(hat_fit.get("cut"))
    squash = fit_scale(hair_fit, hat_fit) if mode == "puff" else 1
    squash_dy = (SQUASH_ANCHOR - N/2) * (1-squash)

    def hair_layer(key):
        actual = key + "UnderHat" if use_cut and hair_fit.get("useUnderHat") and not hat_fit.get("tuckedTop") else key
        if actual not in hair["layers"]:
            actual = key
        src = hair.get("layers", {}).get(actual)
        if not src:
            return None
        mask = hair.get("mask", {}).get(actual)
        part = dye(src, mask, hair.get("ref", {}).get(actual, 128), hair_color)
        back_dx = variants.get("hairBackDx", {}).get(shape, 0) if key == "back" else 0
        if use_cut:
            cut_place = dict(hat_fit.get("place", {}))
            cut_place["dx"] = cut_place.get("dx", 0) - back_dx
            cut = transform(rgba(hat_fit["cut"]), cut_place)
            keep = 1 - np.asarray(cut.getchannel("A"), dtype=np.float32) / 255
            pixels = np.asarray(part).copy()
            pixels[..., 3] = np.rint(pixels[..., 3] * keep).astype(np.uint8)
            part = Image.fromarray(pixels, "RGBA")
        if squash < 1 or back_dx:
            part = transform(part, {"dx": back_dx}, scale_y=squash, dy_extra=squash_dy)
        return part

    canvas = Image.new("RGBA", (N, N))
    for key in ("back", "fill"):
        layer = hair_layer(key)
        if layer:
            canvas.alpha_composite(layer)
    canvas.alpha_composite(base)
    front = hair_layer("front")
    ear_variants = variants["ears"]
    ear = None
    if hair["id"] not in {"hair_straight_long", "hair_bob", "hair_wavy_long",
                           "hair_bangs_long", "hair_braids", "hair_headscarf",
                           "hair_half_up", "hair_curly_long"}:
        ear_src = ear_variants["layer"].replace("{ears}", "small").replace("{shape}", shape)
        ear_mask = ear_variants["mask"].replace("{ears}", "small").replace("{shape}", shape)
        ear = dye(ear_src, ear_mask, ear_variants["ref"], skin_color)
    if ear and hair["id"] == "hair_wavy_medium":
        canvas.alpha_composite(ear)
    if front:
        canvas.alpha_composite(front)
    if ear and hair["id"] != "hair_wavy_medium":
        canvas.alpha_composite(ear)
    cap = dye(hat["layer"], hat.get("mask"), hat.get("ref", 128), hat.get("color"))
    hair_dy = hat_fit.get("hairDy", {}).get(hair["id"], 0)
    hat_place = {**hat_fit.get("place", {}),
                 "dy": hat_fit.get("place", {}).get("dy", 0) + hair_dy}
    canvas.alpha_composite(transform(cap, hat_place))
    return canvas


def main():
    manifest = json.loads((AV / "manifest.json").read_text(encoding="utf-8"))
    slots = manifest["slots"]
    hairs = {item["id"]: item for item in slots["hair"]["items"]}
    skins = {item["id"]: item for item in slots["skin"]["items"]}
    hair_colors = {item["id"]: item for item in slots["hcolor"]["items"]}
    hat_layers = {item["layer"]: item for item in slots["hat"]["items"]}
    hats = {}
    for stem, _, _, _ in HATS:
        key = f"hat/{stem}.webp"
        if key not in hat_layers:
            raise SystemExit(f"Manifestte yeni şapka bulunamadı: {key}")
        hats[stem] = hat_layers[key]
    missing_hair = [hair_id for hair_id in HAIR_IDS if hair_id not in hairs]
    if missing_hair:
        raise SystemExit("Manifestte saç bulunamadı: " + ", ".join(missing_hair))

    columns = len(HATS) * len(SHAPES)
    cell, row_height, title_height = 142, 164, 52
    rows = len(HAIR_IDS) * len(SKINS)
    hat_paths = {hat["layer"] for hat in hats.values()}
    options = [item for item in slots["hat"]["items"] if item["layer"] in hat_paths]
    variants = manifest["variants"]
    width = max(columns, len(options))*cell + 12
    sheet = Image.new("RGB", (width, title_height+rows*row_height+212), BG)
    draw = ImageDraw.Draw(sheet)
    title = ImageFont.truetype("NotoSans-Regular.ttf", 20)
    label = ImageFont.truetype("NotoSans-Regular.ttf", 12)
    draw.text((12, 10), "Şapka partisi 2 · 128 px · saç × ten × yüz biçimi", font=title, fill=INK)
    hcolor = hair_colors["hcolor_dark_brown"]["color"]
    shirt = next((item for item in slots.get("clothes", {}).get("items", []) if item["id"] == "clothes_tshirt"), None)
    def dressed_base(shape, color):
        base_src = variants["base"].replace("{shape}", shape)
        mask_src = variants["mask"].replace("{shape}", shape)
        base = dye(base_src, mask_src, manifest["base"]["skinRef"], color).copy()
        if shirt:
            base.alpha_composite(dye(shirt["layer"], shirt.get("mask"), shirt.get("ref", 128), "8aa6c8"))
        return base

    row = 0
    for hair_id in HAIR_IDS:
        hair = hairs[hair_id]
        for skin_name, skin_id in SKINS:
            skin = skins[skin_id]
            y = title_height + row*row_height
            draw.text((8, y+2), f'{hair["name"]} · {skin_name}', font=label, fill=INK)
            for shape_index, (shape_name, shape) in enumerate(SHAPES):
                base = dressed_base(shape, skin["color"])
                for index, (stem, _, _, _) in enumerate(HATS):
                    x = 4 + (shape_index*len(HATS) + index)*cell
                    image = hat_avatar(base, hair, hats[stem], variants, shape, skin["color"], hcolor)
                    tile(sheet, image, (x, y+18), 128)
                    draw.text((x, y+147), f"{shape_name} · {stem}", font=label, fill=INK)
            row += 1

    strip_y = title_height + rows*row_height + 4
    draw.text((8, strip_y), "Renk varyantları · aynı çizimin bütün renkleri", font=label, fill=INK)
    neutral_skin = skins["skin_light"]["color"]
    base = dressed_base("oval", neutral_skin)
    for index, item in enumerate(options):
        y = strip_y + 18
        x = 4 + index*cell
        image = hat_avatar(base, hairs["hair_short"], item, variants, "oval", neutral_skin, hcolor)
        tile(sheet, image, (x, y), 128)
        name, _, color = item["name"].partition(" (")
        draw.text((x, y+130), name, font=label, fill=INK)
        if color:
            draw.text((x, y+144), color.removesuffix(")"), font=label, fill=INK)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT, optimize=True)
    print(OUT)


if __name__ == "__main__":
    main()

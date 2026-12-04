"""Package selected ImageGen garments and derive their poses with the existing avatar pipeline."""
import argparse
import importlib.util
import json
from pathlib import Path
import re

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

from faz3_katmanlari_hazirla import X, Y, alpha_image, fit_garment, shirt_area
from katmanlari_hazirla import PILOT, RAW_SIDE, SOURCE, align_canvas, curve, face_transform, rgba
from paketle import PUBLIC, _gray_in_mask, _mask_at_512, _ref, _rgba_at_512, _save_layer

GARMENTS = {
    "knit_sweater": ("Örgü kazak", 20, True, "long"),
    "denim_jacket": ("Kot ceket", 30, False, "long"),
    "plaid_shirt": ("Kareli gömlek", 20, True, "short"),
    "pajama": ("Yıldızlı pijama", 15, True, "long"),
    "raincoat": ("Yağmurluk", 25, True, "long"),
    "dress": ("Fırfır yakalı elbise", 25, True, "short"),
    "vest": ("Yelek ve gömlek", 25, True, "long"),
    "firefighter": ("İtfaiyeci ceketi", 50, False, "long"),
    "chef": ("Aşçı ceketi", 40, False, "long"),
    "pirate": ("Korsan kıyafeti", 45, False, "long"),
    "princess": ("Prenses elbisesi", 55, True, "short"),
}
RAW = SOURCE / "imagegen" / "kiyafet2"
HERE = Path(__file__).resolve().parent
RESAMPLE = Image.Resampling.LANCZOS


def read(path):
    return json.loads(path.read_text())


def write(path, contents):
    serialized = json.dumps(contents, ensure_ascii=False, indent=2)
    # Match the compact hair/hat profiles already in the avatar manifest.
    serialized = re.sub(r'"top": \[\s+([\d,\s]+?)\s+\]',
                        lambda match: '"top": [' + re.sub(r'\s+', ' ', match[1]) + ']', serialized)
    path.write_text(serialized + "\n")


def registered(stem, original):
    source = rgba(RAW / f"{stem}.png").resize((RAW_SIDE, RAW_SIDE), RESAMPLE)
    opacity = np.asarray(source.getchannel("A"))
    labels, _ = ndimage.label(opacity > 16)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    if sizes.max() == 0:
        raise ValueError(f"{stem}: empty ImageGen alpha")
    region = ndimage.binary_dilation(labels == sizes.argmax(), iterations=2)
    source.putalpha(Image.fromarray(opacity * region))
    sx, _, tx, _, sy, ty = face_transform(original, source)
    # Use the same neck split as the base packer. Face registration can drift a
    # few pixels at the waist, so anchor the torso to its actual bottom row.
    neck_y = 844
    raw_neck = sy * neck_y + ty
    raw_bottom = np.flatnonzero(region.any(axis=1))[-1]
    torso_scale = (raw_bottom - raw_neck) / (RAW_SIDE - 1 - neck_y)
    top = source.transform((RAW_SIDE, neck_y), Image.Transform.AFFINE,
                           (sx, 0, tx, 0, sy, ty), Image.Resampling.BICUBIC)
    torso = source.transform((RAW_SIDE, RAW_SIDE - neck_y), Image.Transform.AFFINE,
                             (sx, 0, tx, 0, torso_scale, raw_neck), Image.Resampling.BICUBIC)
    restored = Image.new("RGBA", source.size)
    restored.paste(top)
    restored.paste(torso, (0, neck_y))
    return align_canvas(restored)


def skin_chroma(rgb):
    red, green, blue = np.moveaxis(rgb, -1, 0)
    return (curve(red - green, 22, 43) * curve(green - blue, 18, 40)
            * curve(red - green - .55 * (green - blue), 5, 19))


def cloth_chroma(layer):
    pixels = np.asarray(layer)
    red, green, blue = np.moveaxis(pixels[..., :3].astype(np.float32), -1, 0)
    # Neutral seams, ivory trims, gold motifs and the jewel retain their original colors.
    return (curve(green - red, 4, 20) * curve(blue - red, 3, 16)
            * curve(pixels[..., 3].astype(float), 20, 130))


def isolate(stem, length, source, base, tee):
    pixels = np.asarray(source)
    alpha = pixels[..., 3] / 255
    warm = skin_chroma(pixels[..., :3].astype(np.float32))
    # Retain the original portrait neck and the new garment's drawn collar.
    neck = (np.abs(X - 512) < 121) & (Y < 775)
    cut = np.asarray(Image.fromarray(np.uint8(255 * neck * warm)).filter(ImageFilter.MaxFilter(3))) / 255
    cutoff = 625 if stem in {"raincoat", "chef"} else 641
    if stem == "firefighter":
        # Mustard and reflector yellow are too close to the portrait's warm
        # skin for the chroma key. Trace its raised collar opening instead.
        edge = np.interp(X / 2, [0, 201, 213, 222, 237, 256, 277, 289, 303, 315, 512],
                         [300, 300, 310, 322, 328, 333, 330, 325, 313, 300, 300])
        cut = 1 - curve(Y - 2 * edge, -1, 1)
        cutoff = 600
    if stem == "pirate":
        # Retain the gold lapels and reddish shirt. This low neckline keeps the
        # ImageGen skin below the original portrait's neck and recolors it.
        edge = np.interp(X / 2, [0, 212, 218, 226, 239, 254, 269, 282, 290, 300, 512],
                         [305, 305, 328, 344, 352, 358, 356, 349, 338, 305, 305])
        opening = (Y < edge * 2) & (X > 424) & (X < 600)
        cut = opening * (1 - curve(Y, 640, 669))
        cutoff = 607
    layer = fit_garment(alpha_image(pixels, (Y >= cutoff) * alpha * (1 - cut)), stem, base, tee)
    if length == "long" and stem != "pirate":
        return layer, None, layer
    pixels = np.asarray(layer)
    warm = skin_chroma(pixels[..., :3].astype(np.float32))
    side = np.abs(X - 512) > 130
    if stem == "pirate":
        bare = (Y < 721) & (Y > 638) & (abs(X - 512) < 77) & (pixels[..., 3] > 70) & (warm > .53)
    else:
        bare = (Y > 815) & side & (pixels[..., 3] > 70) & (warm > .24)
    if bare.sum() < 500:
        raise ValueError(f"{stem}: no bare arms found")
    skin = ndimage.gaussian_filter(bare.astype(np.float32), .85) * (pixels[..., 3] > 0)
    # Keep the ImageGen arm outline when standing. Bent sleeves sample the fabric alone.
    cut = ndimage.binary_dilation(bare, iterations=5)
    donor = alpha_image(pixels, pixels[..., 3] / 255 * (1 - cut))
    return layer, Image.fromarray(np.uint8(np.rint(255 * skin))), donor


def pack_card(stem, donor, mask):
    bounds = donor.getchannel("A").point(lambda value: 255 if value > 80 else 0).getbbox()
    card = Image.new("RGBA", (512, 512))
    art = donor.crop(bounds)
    scale = min(464 / art.width, 440 / art.height)
    art = art.resize((round(art.width * scale), round(art.height * scale)), RESAMPLE)
    origin = ((512 - art.width) // 2, (512 - art.height) // 2)
    card.paste(art, origin)
    card_mask = None
    if mask is not None:
        card_mask = Image.new("L", card.size)
        card_mask.paste(mask.crop(bounds).resize(art.size, RESAMPLE), origin)
        card = _gray_in_mask(card, card_mask)
    layer, mask_path, ref = _save_layer(f"clothes/{stem}-card.webp", card, card_mask)
    return {"layer": layer, **({"mask": mask_path, "ref": ref} if mask_path else {})}


def package(stems):
    path = PUBLIC / "manifest.json"
    manifest = read(path)
    original = rgba(PILOT / "imagegen/base.png").resize((RAW_SIDE, RAW_SIDE), RESAMPLE)
    base = np.asarray(rgba(SOURCE / "base/base.png"))
    base_skin = np.asarray(Image.open(SOURCE / "base/base_skinmask.png").convert("L"))
    tee = shirt_area(base, base_skin)
    items = []
    for stem in stems:
        name, price, tintable, length = GARMENTS[stem]
        layer, skin, donor = isolate(stem, length, registered(stem, original), base, tee)
        master = SOURCE / "clothes" / f"{stem}.png"
        layer.save(master)
        layer = _rgba_at_512(master)
        donor = donor.resize((512, 512), RESAMPLE)
        mask = None
        if tintable:
            mask = Image.fromarray(np.uint8(np.rint(255 * cloth_chroma(layer))))
            mask.save(master.with_stem(f"{stem}_mask"))
            layer = _gray_in_mask(layer, mask)
            donor = _gray_in_mask(donor, mask)
        entry = {"id": f"clothes_{stem}", "name": name, "price": price, "tintable": tintable}
        if skin is not None:
            skin.save(master.with_stem(f"{stem}_skin_mask"))
            skin_mask = _mask_at_512(master.with_stem(f"{stem}_skin_mask"))
            layer = _gray_in_mask(layer, skin_mask)
            skin_path = f"clothes/{stem}_skin_mask.webp"
            skin_mask.save(PUBLIC / skin_path, lossless=True, method=6)
            entry.update(skinMask=skin_path, skinRef=_ref(layer, skin_mask))
            entry["poseLayer"], _, _ = _save_layer(f"clothes/{stem}_fabric.webp", donor)
        layer_path, mask_path, ref = _save_layer(f"clothes/{stem}.webp", layer, mask)
        entry["layer"] = layer_path
        if mask_path:
            entry.update(mask=mask_path, ref=ref)
        entry["card"] = pack_card(stem, donor, mask)
        items.append(entry)
    catalog = manifest["slots"]["clothes"]["items"]
    updates = {item["id"]: item for item in items}
    manifest["slots"]["clothes"]["items"] = [updates.pop(item["id"], item) for item in catalog] + list(updates.values())
    write(path, manifest)


def load_pipeline(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def make_poses(stems):
    import sys

    sys.path.insert(0, str(HERE / "v2_kiyafet"))
    import uyarla as cradle

    load_pipeline("reach", HERE.parent / "kol_duzelt/uret.py").main(stems)
    load_pipeline("held", HERE.parent / "elimde_v2/uret.py").make_poses(stems)
    load_pipeline("contact", HERE / "temas_kolu/uyarla.py").main(stems)
    cradle.main(stems)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stems", nargs="*", metavar="KIYAFET")
    args = parser.parse_args()
    stems = args.stems or list(GARMENTS)
    if unknown := set(stems) - GARMENTS.keys():
        parser.error(f"Bilinmeyen kıyafet: {', '.join(sorted(unknown))}")
    manifest_path = PUBLIC / "manifest.json"
    old_manifest = manifest_path.read_bytes()
    try:
        package(stems)
        make_poses(stems)
    except BaseException:
        # Newly generated artwork stays out of the catalog if a pose fails.
        manifest_path.write_bytes(old_manifest)
        raise


if __name__ == "__main__":
    main()

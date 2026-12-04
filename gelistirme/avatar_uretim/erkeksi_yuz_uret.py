"""ImageGen kaynaklarını ve mevcut kirpiksiz göz kırpımını 512 px katmanlara paketle."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull


HERE = Path(__file__).resolve().parent
SRC = HERE / "kaynak/imagegen/erkeksi_yuz"
AV = HERE.parents[1] / "public/av"
FEATURES = AV / "features"
SIZE = (512, 512)
LUMA = [.2126, .7152, .0722]
Y, X = np.mgrid[:512, :512]
REFS = FEATURES / "refs.json"
EYES = {"sharp": (61, 31, 12), "bold": (64, 34, 13), "small": (44, 35, 12)}
CROPPED = {"gentle": "gentle", "sparkle": "bright", "upturned": "upturn"}


def save(path, image):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, lossless=True)


def source(name):
    with Image.open(SRC / f"{name}.png") as image:
        return image.convert("RGBA")


def tile(image, width, height):
    rgba = np.array(image)
    alpha = rgba[:, :, 3].astype(float)
    # Reject the transparent canvas's faint stray pixels before registration.
    rgba[:, :, 3] = np.rint(np.clip((alpha - 24) / 226, 0, 1) * 255)
    image = Image.fromarray(rgba)
    box = image.getchannel("A").point(lambda value: 255 if value > 96 else 0).getbbox()
    if box is None:
        raise ValueError("ImageGen kırpımında çizim bulunamadı")
    x0, y0, x1, y1 = box
    bounds = (max(0, x0 - 4), max(0, y0 - 4), min(image.width, x1 + 4), min(image.height, y1 + 4))
    image = image.crop(bounds)
    if height is None:
        height = round(image.height * width / image.width)
    return image.resize((width, height), Image.Resampling.LANCZOS)


def place(canvas, sprite, cx, cy):
    canvas.alpha_composite(sprite, (cx - sprite.width // 2, cy - sprite.height // 2))


def pair(image, width, height, cy):
    canvas = Image.new("RGBA", SIZE)
    for (start, end), cx in zip(((0, image.width // 2), (image.width // 2, image.width)), (204, 309)):
        place(canvas, tile(image.crop((start, 0, end, image.height)), width, height), cx, cy)
    return canvas


def plane(values):
    return Image.fromarray(np.rint(np.clip(values, 0, 255)).astype("uint8"))


def convex_region(seed):
    sy, sx = np.where(seed)
    hull = ConvexHull(np.column_stack((sx, sy)))
    rows, cols = slice(sy.min(), sy.max() + 1), slice(sx.min(), sx.max() + 1)
    coordinates = np.stack((X[rows, cols], Y[rows, cols]), axis=-1)
    normals, offsets = hull.equations[:, :2], hull.equations[:, 2]
    result = np.zeros(SIZE, dtype=bool)
    result[rows, cols] = np.all(coordinates @ normals.T + offsets <= .25, axis=-1)
    return result


def eye_motion(eye, opening):
    rgba = np.array(eye)
    red, green, blue = rgba[:, :, :3].astype(float).transpose((2, 0, 1))
    lum = rgba[:, :, :3] @ LUMA
    visible = np.asarray(opening.getchannel("A")) > 110
    seed = visible & (red > 1.24 * green) & (green > blue + 10) & (lum < 170)
    # The eyelid can also be brown. Keep the large iris region on each side,
    # then fill the pupil and catchlights inside its color boundary.
    iris = np.zeros(SIZE, dtype=bool)
    for half in (X < 256, X >= 256):
        core = ndi.binary_opening(seed & half)
        labels, _ = ndi.label(core)
        counts = np.bincount(labels.ravel())
        counts[0] = 0
        iris |= convex_region(labels == counts.argmax())
    # Follow the iris edges but give the moving texture enough vertical bleed
    # to stay flush to the eyelids during the small horizontal gaze shift.
    border = ndi.binary_dilation(iris, iterations=2)
    surround = ndi.binary_dilation(border, structure=np.ones((7, 1), dtype=bool))
    pixels = border & ndi.binary_erosion(visible)
    nearest = ndi.distance_transform_edt(~pixels, return_distances=False, return_indices=True)
    moving = Image.fromarray(rgba[tuple(nearest)])
    moving.putalpha(plane(255 * ndi.gaussian_filter(surround.astype(float), .55)))
    empty = rgba.copy()
    white = np.median(rgba[visible & (lum > 179), :3], axis=0)
    erase = (border * np.asarray(opening.getchannel("A")) / 255).astype(float)[..., None]
    empty[:, :, :3] = np.rint(rgba[:, :, :3] * (1 - erase) + white * erase)
    return Image.fromarray(empty), moving, border & visible


def eye_kit(name, width, height, blink_height):
    raw = source(name)
    midpoint = raw.height // 2
    eye = pair(raw.crop((0, 0, raw.width, midpoint)), width, height, 217)
    blink = pair(raw.crop((0, midpoint, raw.width, raw.height)), width, blink_height, 219)
    rgba = np.array(eye)
    red, green, blue = rgba[:, :, :3].astype(float).transpose((2, 0, 1))
    lum = rgba[:, :, :3] @ LUMA
    aperture = np.zeros_like(lum, dtype=bool)
    outline = rgba[:, :, 3] > 200
    for half in (X < 256, X >= 256):
        # As in Faz 8, the hull wraps the lit sclera and iris and fills the pupil.
        aperture |= convex_region(half & outline & (lum > 63))
    aperture &= outline
    soft = ndi.gaussian_filter(aperture.astype(float), .48)
    opening = Image.new("RGBA", SIZE, "white")
    opening.putalpha(plane(soft * 255))
    empty, moving, iris = eye_motion(eye, opening)
    warm = np.clip((red - green * 1.18) / 18, 0, 1) * np.clip((green - blue) / 11, 0, 1)
    warm *= np.clip((lum - 30) / 18, 0, 1) * np.clip((180 - lum) / 50, 0, 1) * iris
    files = {"": eye, "_closed": blink, "_empty": empty,
             "_iris": moving, "_open": opening, "_mask": plane(warm * 255).convert("RGB")}
    for suffix, image in files.items():
        save(FEATURES / f"eshape_{name}{suffix}.webp", image)
    return round(float((lum * warm).sum() / warm.sum()), 4)


def crop_lashes(refs):
    with TemporaryDirectory() as directory:
        cropped = Path(directory)
        for name, original in CROPPED.items():
            subprocess.run([sys.executable, str(HERE / "kirpiksiz_goz.py"), str(FEATURES),
                            original, str(cropped), "5", "1"], check=True)
            for suffix in ("", "_closed"):
                shutil.copyfile(cropped / f"eshape_{original}_plain{suffix}.webp",
                                FEATURES / f"eshape_plain_{name}{suffix}.webp")
            for suffix in ("_open", "_mask"):
                shutil.copyfile(FEATURES / f"eshape_{original}{suffix}.webp",
                                FEATURES / f"eshape_plain_{name}{suffix}.webp")
            prefix = FEATURES / f"eshape_plain_{name}"
            with Image.open(f"{prefix}.webp") as eye, Image.open(f"{prefix}_open.webp") as opening:
                empty, moving, _ = eye_motion(eye.convert("RGBA"), opening)
            save(Path(f"{prefix}_empty.webp"), empty)
            save(Path(f"{prefix}_iris.webp"), moving)
            refs[f"plain_{name}"] = refs[original]


def clean_mouth():
    # The existing face has a baked-in smile. Interpolate that strip's
    # surrounding gray skin before the selected transparent mouth is applied.
    base = np.array(Image.open(AV / "base/base_oval.webp").convert("RGB")).astype(float)
    top, bottom = 258, 281
    t = np.clip((Y - top) / (bottom - top), 0, 1)[..., None]
    system_skin = base[top] * (1 - t) + base[bottom] * t
    ink = (base @ LUMA < 156) & (X >= 221) & (X <= 290) & (Y >= 259) & (Y <= 276)
    feather = ndi.distance_transform_edt(~ink)
    alpha = np.clip((7 - feather) / 5, 0, 1) * np.clip((Y - 256) / 3, 0, 1)
    layer = Image.fromarray(np.rint(system_skin).astype("uint8")).convert("RGBA")
    layer.putalpha(plane(alpha * 255))
    save(FEATURES / "clear_mouth.webp", layer)


def clean_eyes():
    # Also clear the new shapes when the closed lids are drawn over the live iris.
    base = np.array(Image.open(AV / "base/base_oval.webp").convert("RGB")).astype(float)
    eye_zone = (X >= 163) & (X <= 349) & ((X < 241) | (X > 272)) & (Y >= 189) & (Y <= 241)
    labels, _ = ndi.label((np.ptp(base, axis=2) > 8) & eye_zone)
    ink = np.isin(labels, [labels[219, 206], labels[219, 307]])
    for name in (*EYES, *(f"plain_{name}" for name in CROPPED)):
        with Image.open(FEATURES / f"eshape_{name}.webp") as eye:
            ink |= np.asarray(eye.getchannel("A")) > 0
    distance = ndi.distance_transform_edt(~ink)
    fill = distance < 8
    shade = base @ LUMA
    nearest = ndi.distance_transform_edt(fill, return_distances=False, return_indices=True)
    shade[fill] = shade[tuple(nearest)][fill]
    # Diffuse existing skin shading through the eye footprint with its border fixed.
    for _ in range(180):
        shade[179:250, 153:359] = np.where(
            fill[179:250, 153:359],
            (shade[178:249, 153:359] + shade[180:251, 153:359]
             + shade[179:250, 152:358] + shade[179:250, 154:360]) / 4,
            shade[179:250, 153:359],
        )
    layer = plane(shade).convert("RGBA")
    layer.putalpha(plane(np.clip((8 - distance) / 5, 0, 1) * 255))
    save(FEATURES / "clear_eyes_soft.webp", layer)


def pack():
    refs = json.loads(REFS.read_text())
    for name, dimensions in EYES.items():
        refs[name] = eye_kit(name, *dimensions)
    crop_lashes(refs)
    REFS.write_text(json.dumps(refs, indent=2) + "\n")
    clean_eyes()

    for name, height in (("angled", 18), ("thick_flat", 15), ("scar", 17)):
        save(FEATURES / f"brow_{name}.webp", pair(source(name), 62, height, 177))
    for name, width, height, cy in (("grin", 56, 16, 267), ("confident", 43, 11, 267)):
        canvas = Image.new("RGBA", SIZE)
        place(canvas, tile(source(name), width, height), 256, cy)
        save(AV / f"mouths/mouth_{name}.webp", canvas)
    clean_mouth()

    bandage = Image.new("RGBA", SIZE)
    place(bandage, tile(source("bandaid"), 24, None), 309, 269)
    save(AV / "cheeks/cheek_bandaid.webp", bandage)
    dirt = Image.new("RGBA", SIZE)
    dust = source("dirt")
    place(dirt, tile(dust, 22, None), 304, 268)
    place(dirt, tile(dust, 11, None).transpose(Image.Transpose.FLIP_LEFT_RIGHT), 254, 245)
    save(AV / "cheeks/cheek_dirt.webp", dirt)


if __name__ == "__main__":
    pack()

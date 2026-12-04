"""Render the seven acceptance views from the packaged avatar layers at 128 px."""
import argparse
from functools import lru_cache
import json
from pathlib import Path
import re

from PIL import Image, ImageChops, ImageDraw, ImageFont

from kiyafet2_uret import GARMENTS
from onizle_faz1 import BG, FONT, INK, LANCZOS
from paketle import PUBLIC, tint

OUT = Path(__file__).resolve().parent / "kaynak/onizleme_kiyafet2.png"
REJECTED = OUT.with_name("kiyafet2_basketbol_kontrol.png")
SIZE = 512
POSES = ("Yanımda", "Kucak · tavşan", "Kucak · kedi", "Kucak · köpek",
         "Uzanma", "Elimde · top", "Elimde · kitap")
COLORS = ("ccolor_blue", "ccolor_red", "ccolor_green")
SKINS = ("skin_light", "skin_dark")
HATS = {"firefighter": "hat_fire", "chef": "hat_chef", "pirate": "hat_pirate", "princess": "hat_crown"}


def read(path):
    return json.loads((PUBLIC / path).read_text())


@lru_cache(maxsize=128)
def image(path, mode="RGBA"):
    with Image.open(PUBLIC / path) as sprite:
        return sprite.convert(mode)


def dye(sprite, mask, ref, color):
    return tint(sprite, image(mask, "L"), ref, color) if mask and color else sprite


def place(canvas, sprite, scale=1, dx=0, dy=0):
    width = round(SIZE * scale)
    if sprite.size != (width, width):
        sprite = sprite.resize((width, width), LANCZOS)
    canvas.alpha_composite(sprite, (round((SIZE - width) / 2 + dx), round((SIZE - width) / 2 + dy)))


@lru_cache(maxsize=48)
def dyed_pose(src, sm, sr, skin, cm, cr, cloth):
    return dye(dye(image(src), sm, sr, skin), cm, cr, cloth)


def pose_layer(art, skin, cloth, front=False):
    src = art["front" if front else "body"]
    sm = art.get("frontSkinMask", art["skinMask"]) if front else art["skinMask"]
    cm = art.get("frontClothMask", art.get("clothMask")) if front else art.get("clothMask")
    return dyed_pose(src, sm, art["skinRef"], skin, cm, art.get("clothRef"), cloth).copy()


class Renderer:
    def __init__(self):
        self.avatar = read("manifest.json")
        self.items = {item["id"]: item for slot in self.avatar["slots"].values() for item in slot["items"]}
        self.v2 = read("pose/v2/manifest.json")
        self.cradle = next(t for t in self.v2["poses"] if t["name"] == "cradle")
        self.reach = read("pose/reach/manifest.json")
        self.held = read("held/poses.json")
        self.objects = read("held/art.json")
        jaw_path = PUBLIC.parents[1] / "src/avatar/poseV2Jaw.ts"
        jaw = json.loads(re.search(r"  oval: (\[.*\]),", jaw_path.read_text())[1])
        self.jaw = Image.new("L", (SIZE, SIZE))
        ImageDraw.Draw(self.jaw).polygon([(0, 0), (512, 0), (512, 260), *jaw[::-1], (0, 260)], fill=255)

    @lru_cache(maxsize=4)
    def face(self, skin, clip=False):
        art = self.avatar["variants"]
        src, mask = (art[key].replace("{shape}", "oval") for key in ("base", "mask"))
        face = dye(image(src), mask, self.avatar["base"]["skinRef"], skin)
        if clip:
            face = face.copy()
            face.putalpha(ImageChops.multiply(face.getchannel("A"), self.jaw))
        return face

    def wardrobe(self, stem):
        hair = self.items["hair_wavy_long" if stem == "raincoat" else "hair_short"]
        color = self.items["hcolor_dark_brown"]["color"]
        hat = self.items[HATS[stem]] if stem in HATS else None
        fit = hat.get("fit", {}) if hat else {}
        place_config = fit.get("place", {})
        cut = Image.new("RGBA", (SIZE, SIZE))
        if fit.get("cut"):
            place(cut, image(fit["cut"]), **place_config)
        back, front = [], []
        for kind in ("back", "fill", "front"):
            src = hair["layers"].get(kind)
            if not src:
                continue
            piece = dye(image(src), hair["mask"].get(kind), hair["ref"].get(kind), color)
            if fit.get("cut"):
                removal = cut.getchannel("A").copy()
                if kind == "front":
                    top = fit.get("tuckedTop", {}).get(hair["id"], hair["fit"].get("tuckedTop", {}).get(fit["cut"]))
                    if top:
                        ImageDraw.Draw(removal).rectangle((0, 0, SIZE, top), fill=255)
                piece = piece.copy()
                piece.putalpha(ImageChops.subtract(piece.getchannel("A"), removal))
            (front if kind == "front" else back).append(piece)
        if hat:
            headwear = Image.new("RGBA", (SIZE, SIZE))
            place(headwear, dye(image(hat["layer"]), hat.get("mask"), hat.get("ref"), hat.get("color")), **place_config)
            front.append(headwear)
        return back, front

    def render(self, item, pose, skin, cloth, wardrobe):
        gid = item["id"]
        back, front = wardrobe
        canvas = Image.new("RGBA", (SIZE, SIZE))
        if pose == 0:
            for layer in back:
                place(canvas, layer)
            place(canvas, self.face(skin))
            garment = dye(image(item["layer"]), item.get("mask"), item.get("ref"), cloth)
            place(canvas, dye(garment, item.get("skinMask"), item.get("skinRef"), skin))
            for layer in front:
                place(canvas, layer)
            kid = canvas
            canvas = Image.new("RGBA", (SIZE, SIZE))
            place(canvas, kid, 1.16, -.145 * SIZE, .115 * SIZE)
            place(canvas, image(self.items["pet_panda"]["image"]), .33, .31 * SIZE, .27 * SIZE)
        elif pose < 4:
            entry = self.cradle["garments"][gid]
            head = {key: self.cradle["head"][key] for key in ("scale", "dx", "dy")}
            top = min(piece.getchannel("A").getbbox()[1] for piece in front)
            top = (top - SIZE / 2) * head["scale"] + SIZE / 2 + head["dy"]
            stage = min(1, (SIZE - 6) / (SIZE - top))

            def staged(piece, scale=1, dx=0, dy=0):
                place(canvas, piece, scale * stage, dx * stage,
                      dy * stage + (1 - stage) * SIZE / 2)

            for layer in back:
                staged(layer, **head)
            staged(pose_layer(entry, skin, cloth))
            for layer in [self.face(skin, clip=True), *front]:
                staged(layer, **head)
            pet = (entry if pose == 1 else self.v2["companions"]["cat"] if pose == 2
                   else {"detail": "pose/v2/cradle-dog-pet.webp"})
            for key in ("pet", "detail", "accessory"):
                if key in pet:
                    staged(image(pet[key]))
            staged(pose_layer(entry, skin, cloth, front=True))
        elif pose == 4:
            scene = self.reach["scenes"]["dog-side"]
            entry = self.reach["poses"][scene["pose"]]["garments"][item["layer"]]
            kid = Image.new("RGBA", (SIZE, SIZE))
            for layer in back:
                place(kid, layer)
            torso = pose_layer({**entry, "skinRef": self.reach["skinRef"]}, skin, cloth)
            torso.putalpha(ImageChops.subtract(torso.getchannel("A"), self.jaw))
            place(kid, torso)
            for layer in [self.face(skin, clip=True), *front]:
                place(kid, layer)
            box = scene["kidBox"]
            scale = box["size"]
            place(canvas, kid, scale, (box["x"] - (1 - scale) / 2) * SIZE, (box["y"] - (1 - scale) / 2) * SIZE)
            px, py, scale = scene["petBox"]
            dog = self.v2["encounters"]["dog-side"]["rest"]
            place(canvas, image(dog), scale, (px - (1 - scale) / 2) * SIZE, (py - (1 - scale) / 2) * SIZE)
        else:
            entry = self.held[gid]
            for layer in back:
                place(canvas, layer)
            torso = pose_layer(entry, skin, cloth)
            torso.putalpha(ImageChops.subtract(torso.getchannel("A"), self.jaw))
            place(canvas, torso)
            for layer in [self.face(skin, clip=True), *front]:
                place(canvas, layer)
            obj = self.objects["football" if pose == 5 else "book"]
            place(canvas, image(obj["item"]))
            place(canvas, pose_layer(entry, skin, cloth, front=True))
        return canvas.resize((128, 128), LANCZOS)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stems", nargs="*", metavar="KIYAFET")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    render = Renderer()
    stems = [key.removeprefix("clothes_") for key in args.stems] or list(GARMENTS)
    width, top, row_height = 1030, 44, 152
    rejected = Image.open(REJECTED).convert("RGBA") if not args.stems else None
    published_height = top + len(stems) * len(POSES) * row_height
    sheet = Image.new("RGBA", (width, published_height + (rejected.height if rejected else 0)), BG)
    draw = ImageDraw.Draw(sheet)
    title, body = (ImageFont.truetype(FONT, size) for size in (19, 13))
    draw.text((10, 10), "Kıyafet partisi 2 · her örnek 128 px", font=title, fill=INK)
    for idx, stem in enumerate(stems):
        item = render.items[f"clothes_{stem}"]
        wardrobe = render.wardrobe(stem)
        colors = COLORS if item["tintable"] else (None,)
        for pose, label in enumerate(POSES):
            y = top + (idx * len(POSES) + pose) * row_height
            draw.text((10, y + 26), item["name"], font=body, fill=INK)
            draw.text((10, y + 48), label, font=body, fill=INK)
            for s, skin in enumerate(SKINS):
                for c, color in enumerate(colors):
                    x = 174 + (3 * s + c) * 141
                    tile = render.render(item, pose, render.items[skin]["color"],
                                         render.items[color]["color"] if color else None, wardrobe)
                    sheet.alpha_composite(tile, (x, y))
                    skin_name = "Açık" if s == 0 else "Koyu"
                    color_name = f" · {render.items[color]['name']}" if color else ""
                    draw.text((x + 2, y + 128), skin_name + color_name, font=body, fill=INK)
    if rejected:
        sheet.alpha_composite(rejected, (0, published_height))
    sheet.convert("RGB").save(args.out, optimize=True)
    print(args.out)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Gol sevinci formaları: kart SVG + yan (side) baskılı forma + poz katmanları.

Çalıştır (proje kökünden):  gelistirme/.venv/bin/python gelistirme/gol-sevinci/goal/uret_goal.py [--player vlahovic] [side] [kart] [poz]
Argümansız: hepsi. --player yalnız belirtilen formanın dosyalarını yazar.

Girdiler
  public/av/clothes/football.webp (+_mask)     yan forma gölge/kalıp kaynağı (ESNETİLMEZ, yalnız boyanır)
  gelistirme/gol-sevinci/formalar/arma/*.svg     kulüp armaları (uret.py üzerinden)
  gelistirme/gol-sevinci/formalar/uret.py        kart + desen/arma/marka/yazı (svg_katman.py üzerinden)
  gelistirme/gol-sevinci/ham/{poz}.png           ImageGen poz çizimi (gri kel kafa, mavi forma, şeftali kol)
  public/av/base/base_oval_small.webp            hizalama referansı (kafa + gözler)
Çıktılar
  public/av/goal/card/{oyuncu}.svg
  public/av/goal/side/{oyuncu}.webp
  public/av/goal/{poz}/arms.webp | basic.webp | {oyuncu}.webp
  gelistirme/gol-sevinci/goal/kontrol/*.png      göz kontrol paftaları
"""
import argparse, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
KOK = HERE.parents[2]
AV = KOK / "public/av"
OUT = AV / "goal"
CACHE = HERE / "_ara"
KONTROL = HERE / "kontrol"
HAM = HERE.parent / "ham"
OYUNCULAR = ["icardi", "yildiz", "yamal", "trossard", "messi", "ronaldo", "neymar", "mbappe", "vlahovic"]
POZLAR = ["yildiz", "icardi", "yamal", "trossard"]
SKIN_REF = 190

# ---------------------------------------------------------------- yardımcılar

def rgba(p):
    return np.asarray(Image.open(p).convert("RGBA")).astype(np.float32) / 255.0


def kaydet(a, p):
    p = Path(p); p.parent.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), "RGBA")
    # kayıpsız: kayıplı webp 4:2:0 renk örneklemesi kırmızı/beyaz yaka kenarında benek yapıyor (~35 KB/dosya)
    if p.suffix == ".webp": im.save(p, "WEBP", lossless=True, quality=100, method=6)
    else: im.save(p)


def lum(rgb):  # render.ts ile aynı (Rec.709)
    return rgb[..., 0] * .2126 + rgb[..., 1] * .7152 + rgb[..., 2] * .0722


def hexrgb(h):
    h = h.lstrip("#"); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def poly(pts, w=512, h=512):
    im = Image.new("L", (w, h), 0); ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.asarray(im).astype(np.float32) / 255


def svg_isleri(isler, meta=False):
    CACHE.mkdir(exist_ok=True)
    j = {"isler": isler}
    if meta: j["meta"] = str(CACHE / "meta.json")
    p = CACHE / "is.json"; p.write_text(json.dumps(j), encoding="utf-8")
    subprocess.run(["/usr/bin/python3", str(HERE / "svg_katman.py"), str(p)], check=True)


def golgele(C, L, m0, guc=1.0, parla=1.35):
    """Düz renk C'yi kaynak gölgesiyle boya. L: kaynak parlaklık, m0: o kumaşın ortanca parlaklığı."""
    r = L / max(m0, 1e-3)
    koyu = np.clip(r, 0, 1) ** (0.9 * guc)
    acik = np.clip((L - m0) / max(1 - m0, 1e-3), 0, 1) * parla * guc
    out = C * koyu[..., None]
    return out + (1 - out) * acik[..., None]


def bask_ust(rgb, alpha, bas, L, m0):
    """Baskıyı kumaşın üstüne; kumaş kıvrım gölgesi baskıya da düşer."""
    sh = np.clip(L / max(m0, 1e-3), .55, 1.3) ** .6
    pr = np.clip(bas[..., :3] * sh[..., None], 0, 1)
    a = bas[..., 3:4] * alpha[..., None]
    return rgb * (1 - a) + pr * a


# ---------------------------------------------------------------- kart

def kartlar(oyuncular=OYUNCULAR):
    (OUT / "card").mkdir(parents=True, exist_ok=True)
    svg_isleri([{"tur": "kart", "id": oy, "out": str(OUT / "card" / f"{oy}.svg")} for oy in oyuncular])
    print("kart:", len(oyuncular))


# ---------------------------------------------------------------- yan forma

# football.webp kalıbında elle ölçülen bölgeler (512 tuval)
SIDE = dict(
    tr=(0.637, 258 - 300 * 0.637, 330 - 62 * 0.637),          # forma SVG -> avatar
    kol_sol=[(40, 290), (150, 290), (150, 366), (160, 385), (167, 410), (170, 440), (172, 492), (150, 490), (100, 482), (40, 470)],
    kol_sag=[(470, 290), (362, 290), (362, 368), (354, 385), (349, 410), (346, 440), (345, 492), (366, 490), (416, 482), (470, 470)],
    yaka=[(192, 290), (192, 347), (205, 362), (225, 375), (252, 382), (282, 377), (302, 365), (318, 348), (318, 290)],
    baski=dict(marka=[222, 398, .30, 0], arma=[294, 397, .40, 0], ad=[258, 431, 17, 122, 0], no=[258, 497, 68, 84, 0]),
)


def side(oyuncular=OYUNCULAR):
    src = rgba(AV / "clothes/football.webp")
    mask = np.asarray(Image.open(AV / "clothes/football_mask.webp").convert("L")).astype(np.float32) / 255
    A, rgb = src[..., 3], src[..., :3]
    L = lum(rgb)
    tint = mask * (A > 0)
    beyaz = (1 - tint) * np.clip((L - .35) / (.67 - .35), 0, 1) * (A > 0)
    yy = np.arange(512)[:, None] * np.ones((1, 512))
    # beyaz şerit/manşet ile siyah kumaş arasındaki geçiş pikselleri kumaş parlaması sanılmasın:
    # beyazın 2 px çevresi de şerit/manşet sayılır, gölgesi beyaz ortancaya göre alınır.
    yakin = ndi.binary_dilation(beyaz > .5, iterations=2).astype(np.float32)
    boya = np.clip(tint + beyaz, 0, 1) * yakin
    serit = boya * (yy < 410); manset = boya * (yy >= 410)
    ks, kg, yk = poly(SIDE["kol_sol"]), poly(SIDE["kol_sag"]), poly(SIDE["yaka"])
    yaka = tint * yk * (1 - yakin)
    govde_w = tint * (1 - yk) * (1 - yakin)
    Ls = ndi.gaussian_filter(L, .8)   # siyah kumaşın boya dokusu açık renkte kum gibi durmasın
    m0 = float(np.median(L[(tint > .9) & (yk < .5)]))
    mw = float(np.median(L[beyaz > .9]))
    # yaka alt kenarı / manşet üst kenarı için ince şerit
    def kenar(bolge, alt):
        b = bolge > .5; o = np.zeros_like(bolge)
        for x in range(512):
            c = np.nonzero(b[:, x])[0]
            if len(c) == 0: continue
            if alt: o[max(c.max() - 3, 0):c.max() + 1, x] = 1
            else: o[c.min():c.min() + 3, x] = 1
        return o * b
    yaka_alt = kenar(yaka, True)
    man_ust = kenar(manset, False)
    svg_isleri([{"tur": "desen", "id": oy, "tr": SIDE["tr"], "out": str(CACHE / f"side_{oy}.png")} for oy in oyuncular]
               + [{"tur": "baski", "id": oy, "out": str(CACHE / f"side_{oy}_baski.png"), **SIDE["baski"]} for oy in oyuncular], meta=True)
    meta = json.loads((CACHE / "meta.json").read_text())
    for oy in oyuncular:
        f = meta[oy]
        dg, dks, dkg = (rgba(CACHE / f"side_{oy}_{k}.png")[..., :3] for k in ("govde", "ks", "kg"))
        desen = dg * (1 - ks - kg)[..., None] + dks * ks[..., None] + dkg * kg[..., None]
        out = rgb.copy()
        # gövde + kol kumaşı
        w = govde_w[..., None]; out = out * (1 - w) + golgele(desen, Ls, m0) * w
        # yaka
        yc = hexrgb(f["yaka"][0]) * (1 - yaka_alt[..., None]) + hexrgb(f["yaka"][1]) * yaka_alt[..., None]
        w = yaka[..., None]; out = out * (1 - w) + golgele(np.broadcast_to(yc, out.shape), Ls, m0) * w
        # omuz şeridi: adidas -> omuz rengi, nike -> kumaş deseni
        sc = np.broadcast_to(hexrgb(f["omuz"]), out.shape) if f.get("omuz") else desen
        w = serit[..., None]; out = out * (1 - w) + golgele(sc, L, mw, parla=.25) * w
        # manşet
        mc = hexrgb(f["man"][0]) * (1 - man_ust[..., None]) + hexrgb(f["man"][1]) * man_ust[..., None]
        w = manset[..., None]; out = out * (1 - w) + golgele(np.broadcast_to(mc, out.shape), L, mw, parla=.25) * w
        # baskı (yalnız gövde kumaşına)
        bas = rgba(CACHE / f"side_{oy}_baski.png")
        out = bask_ust(out, govde_w * (1 - ks) * (1 - kg), bas, Ls, m0)
        kaydet(np.dstack([out, A]), OUT / "side" / f"{oy}.webp")
    if oyuncular == OYUNCULAR:
        side_pafta()


def side_pafta():
    base = Image.open(AV / "base/base_oval_small.webp").convert("RGBA")
    W = 4 * 520; im = Image.new("RGBA", (W, ((len(OYUNCULAR) + 3) // 4) * 300), (233, 240, 232, 255))
    for i, oy in enumerate(OYUNCULAR):
        c = Image.new("RGBA", (512, 512), (0, 0, 0, 0)); c.alpha_composite(base)
        c.alpha_composite(Image.open(OUT / "side" / f"{oy}.webp").convert("RGBA"))
        im.alpha_composite(c.crop((60, 220, 452, 512)).resize((392 * 300 // 292, 300)), ((i % 4) * 520 + 50, (i // 4) * 300))
    KONTROL.mkdir(exist_ok=True); im.save(KONTROL / "side_pafta.png")
    print("side pafta:", KONTROL / "side_pafta.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--player", choices=OYUNCULAR)
    parser.add_argument("isler", nargs="*")
    args = parser.parse_args()
    ne = set(args.isler) or {"kart", "side", "poz"}
    oyuncular = [args.player] if args.player else OYUNCULAR
    if "kart" in ne: kartlar(oyuncular)
    if "side" in ne: side(oyuncular)
    if "poz" in ne:
        sys.path.insert(0, str(HERE))
        import poz_isle
        poz_isle.hepsi([a for a in args.isler if a in POZLAR] or None, oyuncular)

#!/usr/bin/env python3
"""Gol pozlarında yaka ile kırpılmış boyun arasındaki saydam deliği kapatan düz ten dolgusu (neck.webp, ref 190).

Proje kökünden: gelistirme/.venv/bin/python gelistirme/gol-sevinci/goal/uret_boyun.py
Taban, forma veya kol çizimi değişirse yeniden çalıştır; sonunda tüm taban x forma bileşimleri denetlenir.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

AV = Path(__file__).resolve().parents[3] / "public/av"
alfa = lambda p: np.asarray(Image.open(p).convert("RGBA"))[..., 3] / 255.0

# goal.ts GOAL_HEAD_CLIP ile aynı
clip = np.zeros((512, 512)); clip[:325] = 1; clip[325:365, 220:292] = 1
tabanlar = [alfa(p) * clip for p in sorted(AV.glob("base/base_*.webp")) if not p.stem.endswith("mask")]
pencere = np.zeros((512, 512), bool); pencere[315:352, 200:313] = True

for poz in ["yildiz", "icardi", "yamal", "trossard"]:
    d = AV / "goal" / poz
    kol = alfa(d / "arms.webp")
    formalar = [alfa(p) for p in sorted(d.glob("*.webp")) if p.stem not in ("arms", "neck")]

    def delikler(boyun):
        """Her satırda iki yanında yaka kumaşı olan, tam örtülmemiş pikseller."""
        u = np.zeros((512, 512), bool)
        for g in formalar:
            k = (g > .5) & pencere
            arada = np.logical_or.accumulate(k, 1) & np.logical_or.accumulate(k[:, ::-1], 1)[:, ::-1]
            for t in tabanlar:
                acik = (1 - t) * (1 - g) * (1 - kol) * (1 - boyun)
                u |= arada & pencere & (acik > .02)
        return u

    def kapali_delikler(boyun):
        """yildiz: el altı çene ile yaka arasında kalan, ten/forma/taban ile çevrili açık alan
        (satır kuralı burada yetmiyor: el yakanın yanlarını örtüyor; y315 üstü de dahil)."""
        u = np.zeros((512, 512), bool)
        for g in formalar:
            for t in tabanlar:
                ort = np.maximum.reduce([t, g, kol, np.broadcast_to(boyun, t.shape)])
                acik = (1 - t) * (1 - g) * (1 - kol) * (1 - boyun)
                kapali = ndi.binary_fill_holes(ort > .5) & ~(ort > .5)
                u |= ndi.binary_dilation(kapali, iterations=2) & pencere_y & (acik > .02)
        return u

    if poz == "yildiz":
        # yalnız ImageGen kaynağında gri boyun/baş olan yer (kol-omuz arası kaynakta saydam: doldurulmaz)
        import sys; sys.path.insert(0, str(Path(__file__).resolve().parent))
        import poz_isle as PI
        ham = PI.U.rgba(PI.U.HAM / "yildiz.png")
        hz = PI.hizala("yildiz")
        kaynak = PI.donustur(PI.katmanla(ham, "yildiz")["kafa"][..., None].astype(np.float32), hz["k"], *hz["t"])[..., 0] > .3
        pencere_y = np.zeros((512, 512), bool); pencere_y[285:390, 195:318] = True
        pencere_y &= ndi.binary_dilation(kaynak, iterations=2)
        delikler = kapali_delikler
    delik = delikler(0)
    # kenar yumuşatması görünmesin: 1 px taşır, ama yalnız kumaşın/boynun altına
    ortulu = np.minimum.reduce(formalar) > .98
    dolgu = delik | (ndi.binary_dilation(delik) & (ortulu | (np.minimum.reduce(tabanlar) > .98)))
    out = np.zeros((512, 512, 4), np.uint8); out[dolgu] = (190, 190, 190, 255)
    Image.fromarray(out, "RGBA").save(d / "neck.webp", "WEBP", lossless=True, exact=True)

    kalan = delikler(alfa(d / "neck.webp")).sum()
    y, x = np.nonzero(dolgu)
    if not len(x):
        assert kalan == 0
        print(f"{poz}: dolgu gerekmiyor, kalan 0")
        continue
    print(f"{poz}: delik {delik.sum()} px -> kalan {kalan}; dolgu x{x.min()}..{x.max()} y{y.min()}..{y.max()}")
    assert kalan == 0

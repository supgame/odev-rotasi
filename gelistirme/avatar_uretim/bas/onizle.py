"""onizle.py: baş katmanlarını render.ts'in boyama/yerleştirme kuralıyla Python'da birleştiren hızlı önizleme (tasarım içindir;
asıl doğrulama tarayıcıda #/denetim). Kullanım: onizle.py <çıkış.png> saç,şapka [saç,şapka ...]  (şapka: yok|cap|pom|...)."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

AV = Path(__file__).resolve().parents[3] / 'public' / 'av'
N = 512
_cache = {}


def img(p):
    if p not in _cache:
        _cache[p] = np.asarray(Image.open(AV / p).convert('RGBA').resize((N, N), Image.LANCZOS), dtype=np.float32) / 255
    return _cache[p]


def tint(rgba, mask, color, ref):
    out = rgba.copy()
    c = np.array([int(color[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
    lum = (0.2126 * rgba[..., 0] + 0.7152 * rgba[..., 1] + 0.0722 * rgba[..., 2]) * 255 / ref
    m = img(mask)[..., 0:1] if mask else 1
    dyed = np.minimum(255, c[None, None, :] * lum[..., None]) / 255
    out[..., :3] = rgba[..., :3] * (1 - m) + dyed * m
    return out


def place(rgba, scale=1, scaleY=None, dx=0, dy=0):
    """Parçayı 512 tuvale render.ts gibi yerleştirir (merkezden ölçek + kaydırma)."""
    sx = scale; sy = scaleY if scaleY is not None else scale
    if sx == 1 and sy == 1 and dx == 0 and dy == 0:
        return rgba
    im = Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA')
    w, h = round(N * sx), round(N * sy)
    im = im.resize((w, h), Image.LANCZOS)
    can = Image.new('RGBA', (N, N))
    can.paste(im, (round((N - w) / 2 + dx), round((N - h) / 2 + dy)))
    return np.asarray(can, np.float32) / 255


def over(dst, src):
    a = src[..., 3:4]
    out = dst.copy()
    out[..., 3:4] = a + dst[..., 3:4] * (1 - a)
    out[..., :3] = (src[..., :3] * a + dst[..., :3] * dst[..., 3:4] * (1 - a)) / np.maximum(out[..., 3:4], 1e-6)
    return out


def compose(parts, bg=(1, .93, .82)):
    can = np.zeros((N, N, 4), np.float32)
    can[..., :3] = bg; can[..., 3] = 1
    for p in parts:
        rgba = img(p['src'])
        if p.get('color'):
            rgba = tint(rgba, p.get('mask'), p['color'], p.get('ref', 128))
        if p.get('keep') is not None:
            rgba = rgba.copy(); rgba[..., 3] *= p['keep']
        rgba = place(rgba, p.get('scale', 1), p.get('scaleY'), p.get('dx', 0), p.get('dy', 0))
        if p.get('sourceRows'):
            t, b = p['sourceRows']; rgba = rgba.copy(); rgba[:int(t), :, 3] = 0; rgba[int(b):, :, 3] = 0
        can = over(can, rgba)
    return Image.fromarray((can[..., :3] * 255).astype(np.uint8))


def sheet(images, labels, cols=6, cw=256):
    from PIL import ImageDraw
    rows = (len(images) + cols - 1) // cols
    W = Image.new('RGB', (cols * cw, rows * (cw + 12)), 'white')
    d = ImageDraw.Draw(W)
    for i, (im, lb) in enumerate(zip(images, labels)):
        x, y = i % cols * cw, i // cols * (cw + 12)
        W.paste(im.resize((cw, cw), Image.LANCZOS), (x, y)); d.text((x + 3, y + cw), lb, fill='black')
    return W

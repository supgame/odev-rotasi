"""Kucakta kenarda duran Elimde eşyaları: el için oyulmuş çizimlerden temiz küçük sürüm.

python3 gelistirme/avatar_uretim/kenar_esya.py   ->  public/av/held/<eşya>-aside.webp
Top: fırlatma karesi (bütün top). Diğerleri: el çizgisi kırıntıları (ince çizgi, ayrı parça) atılır;
çiçekte yumruğun kapladığı bant çıkarılıp saplar birleştirilir.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HELD = Path(__file__).resolve().parents[2] / 'public/av/held'


def largest(alpha: Image.Image, thr=40) -> Image.Image:
    a = alpha.load(); W, H = alpha.size
    seen = bytearray(W * H); best = []
    for y in range(H):
        for x in range(W):
            if a[x, y] > thr and not seen[y * W + x]:
                st = [(x, y)]; seen[y * W + x] = 1; comp = []
                while st:
                    cx, cy = st.pop(); comp.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < W and 0 <= ny < H and not seen[ny * W + nx] and a[nx, ny] > thr:
                            seen[ny * W + nx] = 1; st.append((nx, ny))
                if len(comp) > len(best): best = comp
    m = Image.new('L', alpha.size, 0); p = m.load()
    for x, y in best: p[x, y] = 255
    return m.filter(ImageFilter.MaxFilter(3))


def opened(alpha: Image.Image, r=7) -> Image.Image:
    """İnce çizgileri (el konturu) sil, kalın gövdeyi koru."""
    thick = alpha.point(lambda v: 255 if v > 100 else 0).filter(ImageFilter.MinFilter(r)).filter(ImageFilter.MaxFilter(r + 4))
    return thick


def apply(im: Image.Image, mask: Image.Image) -> Image.Image:
    out = im.copy()
    a = Image.composite(im.getchannel('A'), Image.new('L', im.size, 0), mask)
    out.putalpha(a)
    return out


def trim(im: Image.Image, pad=12) -> Image.Image:
    l, t, r, b = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    s = max(r - l, b - t) + 2 * pad
    out = Image.new('RGBA', (s, s))
    out.alpha_composite(im.crop((l, t, r, b)), ((s - (r - l)) // 2, s - (b - t) - pad))  # alta oturur
    return out.resize((256, 256), Image.LANCZOS)


def remove_band(im: Image.Image, y0: int, y1: int) -> Image.Image:
    W, H = im.size
    out = Image.new('RGBA', (W, H - (y1 - y0)))
    out.alpha_composite(im.crop((0, 0, W, y0)), (0, 0))
    out.alpha_composite(im.crop((0, y1, W, H)), (0, y0))
    return out


def hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3: return pts
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for q in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], q) <= 0: lo.pop()
        lo.append(q)
    for q in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], q) <= 0: up.pop()
        up.append(q)
    return lo[:-1] + up[:-1]


def fill_bites(im: Image.Image, box, light=0) -> Image.Image:
    """Kutudaki parçanın dışbükey zarfında kalan el oyuğunu komşu renklerle doldurur (256 px kenar sürümünde)."""
    x0, y0, x1, y1 = box
    p = im.load()
    pts = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if p[x, y][3] > 128]
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).polygon(hull(pts), fill=255)
    mp = m.load()
    holes = {(x, y) for y in range(y0, y1) for x in range(x0, x1) if mp[x, y] and p[x, y][3] < 200}
    for _ in range(60):
        if not holes: break
        done = []
        for x, y in holes:
            nb = [p[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if (x + dx, y + dy) not in holes and p[x + dx, y + dy][3] > 200
                  and sum(p[x + dx, y + dy][:3]) >= light * 3]
            if nb: done.append(((x, y), tuple(sum(c[i] for c in nb) // len(nb) for i in range(3)) + (255,)))
        for (x, y), c in done: p[x, y] = c; holes.discard((x, y))
    return im


# Kenar sürümünde (256 px) el oyuklarının kutuları.
# Doldurma lekeli çıktı; oyuklar sahnede önündeki çim tutamıyla örtülür (index.css .av-held-aside::after).
BITES: dict = {}


def main():
    src = lambda k: Image.open(HELD / f'{k}.webp').convert('RGBA')
    out = {'football': src('football-motion')}
    for k in ('book', 'toycar', 'kite'):
        im = src(f'{k}-item')
        m = largest(im.getchannel('A'))
        if k != 'kite':  # uçurtmanın ipi ince, açma işlemi onu da silerdi
            m = Image.composite(m, Image.new('L', im.size, 0), opened(im.getchannel('A')))
        out[k] = apply(im, m)
    fl = src('flower-item')
    fl = apply(fl, opened(fl.getchannel('A'), 5))
    out['flower'] = remove_band(fl, *FIST)
    for k, im in out.items():
        t = trim(im)
        for *b, light in BITES.get(k, []): t = fill_bites(t, b, light)
        t.save(HELD / f'{k}-aside.webp', quality=90)
        print(k, 'yazıldı')


FIST = (250, 388)  # flower-item içinde yumruğun kapladığı satırlar (512 px)

if __name__ == '__main__':
    main()

"""İlk v2 kıyafetlerine ait arşiv aracı. Ayrı çizilmiş avuç katmanlarını korur.

Yeni çizimler gelistirme/v3_denetim/canli-atolye/dugme ve yaka klasörlerindedir.
Eski işlemi yalnız bu çizimlerin dışındaki kıyafetlere uygular:

    gelistirme/.venv/bin/python gelistirme/avatar_uretim/v2_kiyafet/uyarla.py            # hepsi
    gelistirme/.venv/bin/python gelistirme/avatar_uretim/v2_kiyafet/uyarla.py knight palm # süzgeç

Kucak hayvanlarının mevcut çizimlerden kesilip yerleştirilmesi: kucak_hayvanlari.py.

Yöntem:
1. Taban: kısa kollu için tişört pozu, uzun kollu için kapüşonlu pozu. Pozun kumaşı
   giysinin kol rengiyle "boyanır" (render.ts dye formülü: renk * lum / ref), yani pozun
   kendi gölgesi, kıvrımı ve dış çizgisi kalır. Önkollar (pozun `front` katmanı ve avuçta
   bükük kol) bu tabandan gelir: ayaktaki çizimde önkol yok.
2. Ayaktaki çizim önce ölçek+kaydırma (IoU araması), sonra satır satır dış hat eşlemesiyle
   poza eğilir. Gövde (yaka, fermuar, desen, zırh, pelerin...) bu eğilmiş çizimden gelir.
   kind='full': bütün gövde çizimden; 'pattern': taban + gölgesiz desen haritası (çizgili);
   'overlay': taban (tişört) + çizimin ayırt edici parçası (salopet kotu).
3. Boyun: 'full' kıyafette tabanın kapüşon/yaka kumaşı omuz hizasının üstünde silinir;
   orada yalnız çizim ve boyun teni kalır (kapüşonun ip delikleri, kapüşon kenarı görünmez).
4. Eller/önkol (ten + çevresindeki koyu kontur) her zaman en üstte kalır.
5. Boyanabilir kıyafette clothMask ayaktaki maskeden eğilir (ayakta boyanan bölge = pozda
   boyanan bölge); kol tabanı ayaktaki kolun maske değeriyle boyanır. Boyanmayanlarda siyah.
6. Tişört/kapüşonlu (elle çizilmiş v2 katmanları) yalnız maskeleri düzeltilir: ten maskesi
   omuz/kenar parlamasını ten sayıyordu (kaynak/ altındaki özgün maskelerden temizlenir).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.optimize import minimize

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
AV = ROOT / 'public/av'
POSE = AV / 'pose/v2'
SRC = HERE / 'kaynak'  # tişört/kapüşonlu pozlarının özgün (düzeltilmemiş) maskeleri
DEBUG = HERE / 'ara'
PALM_ART = {'raincoat', 'plaid_shirt', 'pajama', 'vest', 'blazer', 'chef', 'denim_jacket', 'doctor'}

# Poz başına ayarlar. band: dış hat eşlemesinin ölçüldüğü satırlar (taban başına);
# arm: ayaktaki çizimde karşılığı olmayan bükük kol bölgesi (çokgen, 512 px), tabandan boyanır;
# neck_y: bu satırın üstünde 'full' kıyafette taban kumaşı (kapüşon) silinir.
POSES = {
    'cradle': dict(animal='rabbit', pose='hug',
                   band={'tshirt': (270, 395), 'hoodie': (270, 370)},
                   arm={}, neck_y={'tshirt': 318, 'hoodie': 330}),
    'palm': dict(animal='chick', pose='side',
                 band={'tshirt': (300, 410), 'hoodie': (300, 420)},
                 arm={'hoodie': [(326, 400), (512, 400), (512, 512), (268, 512)]},
                 neck_y={'tshirt': 318, 'hoodie': 335}),
}

# src: public/av/clothes/<src>.webp ; base: taban poz ; kind: yukarıda ;
# sleeve: ayaktaki çizimde kol rengi örnek kutusu (x0, x1, y0, y1) ; yoksa sol kol altından.
# cuff: önkol ucundaki manşet rengi kutusu (isteğe bağlı) ; slices: mont dilimleri.
GARMENTS = {
    'clothes_tshirt': dict(src='tshirt', base='tshirt', kind='orig'),
    'clothes_hoodie': dict(src='hoodie', base='hoodie', kind='orig'),
    'clothes_striped_tee': dict(src='striped_tee', base='tshirt', kind='pattern'),
    'clothes_overalls': dict(src='overalls', base='tshirt', kind='overlay'),
    'clothes_football': dict(src='football', base='tshirt', kind='full', sleeve=(230, 290, 470, 505)),
    'clothes_tracksuit': dict(src='tracksuit', base='hoodie', kind='full'),
    'clothes_collared_sweater': dict(src='collared_sweater', base='hoodie', kind='full'),
    'clothes_blazer': dict(src='blazer', base='hoodie', kind='full'),
    'clothes_astronaut': dict(src='astronaut', base='hoodie', kind='full'),
    'clothes_knight': dict(src='knight', base='hoodie', kind='full'),
    # Dış kenar pelerin. Bükülen önkolun boyası pelerinin altındaki kumaştan gelir.
    'clothes_superhero': dict(src='superhero', base='hoodie', kind='full', sleeve=(138, 162, 472, 503)),
    'clothes_doctor': dict(src='doctor', base='hoodie', kind='full'),
    'clothes_dinosaur': dict(src='dinosaur', base='hoodie', kind='full'),
    'clothes_winter_coat': dict(src='winter_coat', base='hoodie', kind='full', slices=True),
    'clothes_knit_sweater': dict(src='knit_sweater', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_denim_jacket': dict(src='denim_jacket', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_plaid_shirt': dict(src='plaid_shirt', base='tshirt', kind='full', fit_stride=4, donor='plaid_shirt_fabric'),
    'clothes_pajama': dict(src='pajama', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_raincoat': dict(src='raincoat', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_dress': dict(src='dress', base='tshirt', kind='full', fit_stride=4, donor='dress_fabric'),
    'clothes_vest': dict(src='vest', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_firefighter': dict(src='firefighter', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_chef': dict(src='chef', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True),
    'clothes_pirate': dict(src='pirate', base='hoodie', kind='full', fit_stride=4, preserve_shoulder=True, donor='pirate_fabric'),
    'clothes_princess': dict(src='princess', base='tshirt', kind='full', fit_stride=4, donor='princess_fabric'),
}


# ---------------------------------------------------------------- yardımcılar
def load(path: Path, mode='RGBA') -> np.ndarray:
    return np.asarray(Image.open(path).convert(mode)).astype(np.float32)


def lum(rgb: np.ndarray) -> np.ndarray:
    return rgb[..., 0] * .2126 + rgb[..., 1] * .7152 + rgb[..., 2] * .0722


def save_rgba(arr: np.ndarray, path: Path):
    Image.fromarray(np.clip(arr + .5, 0, 255).astype(np.uint8), 'RGBA').save(path, lossless=True, method=6)


def save_mask(arr: np.ndarray, path: Path):
    m = np.clip(arr * 255 + .5, 0, 255).astype(np.uint8)
    Image.fromarray(np.stack([m] * 3, -1), 'RGB').save(path, lossless=True, method=6)


def blur(a, s):
    return ndi.gaussian_filter(a, s)


def premul(rgba):
    a = rgba[..., 3:4] / 255
    return np.concatenate([rgba[..., :3] * a, rgba[..., 3:4]], -1)


def unpremul(p):
    a = p[..., 3:4]
    rgb = np.where(a > .5, p[..., :3] / np.maximum(a, 1e-3) * 255, 0)
    return np.concatenate([rgb, a], -1)


def polygon(pts) -> np.ndarray:
    im = Image.new('L', (512, 512), 0)
    ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.asarray(im) > 0


YY, XX = np.mgrid[0:512, 0:512].astype(np.float32)


# ---------------------------------------------------------------- taban (tişört/kapüşonlu)
def clean_skin(skin: np.ndarray) -> np.ndarray:
    """Ten maskesinden ince parlama/kenar çizgilerini at; gerçek ten (boyun, kol, el) kalır.

    Özgün maskeler omuz kenarındaki parlak yansımayı ve kapüşonlunun dış konturunu ten
    sayıyordu: ten rengi seçilince omuzda ten renkli şerit çıkıyordu. 5 px'ten ince her şey
    açma ile düşer, kalan büyük lekeler 3 px genişletilip özgün yumuşak kenar korunur.
    """
    b = skin > 100
    op = ndi.binary_opening(b, iterations=2)
    lab, n = ndi.label(op)
    sizes = ndi.sum(op, lab, range(1, n + 1))
    keep = ndi.binary_dilation(np.isin(lab, 1 + np.where(sizes > 1500)[0]), iterations=3)
    return skin * keep


def base_layers(pose: str, base: str):
    p = POSE / f'{pose}-{base}'
    body = load(Path(f'{p}-body.webp'))
    front = load(Path(f'{p}-front.webp'))
    skin = clean_skin(load(SRC / f'{pose}-{base}-skin-mask.webp', 'L'))
    cloth = load(SRC / f'{pose}-{base}-cloth-mask.webp', 'L') / 255
    aB = body[..., 3] / 255
    # Özgün kumaş maskesi omuz kenarındaki parlak yansımayı ve dış konturu dışarıda bırakıyor;
    # renkli kumaşta orası gri leke olur. Tenin (ve ten konturunun) dışındaki her yer kumaş.
    rim = (aB > .02) & ~ndi.binary_dilation(skin > 100, iterations=3)
    cloth = np.maximum(cloth, blur(rim.astype(np.float32), .6) * (aB > .02))
    return body, skin, cloth, front


# ---------------------------------------------------------------- hizalama
def extend_down(img: np.ndarray, extra=160) -> np.ndarray:
    """Ayaktaki çizim 512. satırda kesik; altını kendi dönemiyle (çizgi/dilim aralığı) uzat."""
    h = 60
    a = (img[..., 3] if img.shape[2] == 4 else img[..., 0]) if img.ndim == 3 else img
    rows = np.where(a.any(1))[0] if a.max() > 0 else np.array([0])
    tail = img[512 - h:512]
    best, period = None, 64
    for p in range(20, 141):
        if 512 - h - p < rows[0]:
            break
        d = np.abs(tail - img[512 - h - p:512 - p]).mean()
        if best is None or d < best:
            best, period = d, p
    out = np.concatenate([img, np.zeros((extra,) + img.shape[1:], img.dtype)], 0)
    for y in range(512, 512 + extra):
        out[y] = out[y - period]
    return out


def fit_affine(gal: np.ndarray, target: np.ndarray, ylim: int, stride=1):
    """Ayaktaki alfa -> poz kumaşı (ters eşleme): kaynak = (hedef - 256 - t) / s + 256."""
    g = blur(gal / 255, 1.5)
    t = blur(target.astype(np.float32), 1.5)
    y = YY[::stride, ::stride]
    x = XX[::stride, ::stride]
    t = t[::stride, ::stride]
    region = y < ylim

    def cost(p):
        s, r, tx, ty = p
        w = ndi.map_coordinates(g, [(y - 256 - ty) / (s * r) + 256, (x - 256 - tx) / s + 256], order=1)
        inter = (np.minimum(w, t) * region).sum()
        uni = (np.maximum(w, t) * region).sum()
        return -inter / uni + 4 * max(0, abs(np.log(r)) - .08)

    best = None
    for s in (.95, 1.05, 1.15):
        for ty in (-40, -20, 0):
            r = minimize(cost, [s, 1, -18, ty], method='Nelder-Mead',
                         options=dict(xatol=.05, fatol=1e-5, maxiter=500))
            if best is None or r.fun < best.fun:
                best = r
    s, r, tx, ty = best.x
    return (s, s * r, tx, ty), -best.fun


def row_extents(mask: np.ndarray):
    any_ = mask.any(1)
    left = np.where(any_, mask.argmax(1), np.nan).astype(np.float32)
    right = np.where(any_, 511 - mask[:, ::-1].argmax(1), np.nan).astype(np.float32)
    return left, right


def row_stretch(src_aff: np.ndarray, target: np.ndarray, y0: int, y1: int):
    """Afin sonrası dış hattı satır satır poza oturtan yatay doğrusal eşleme (katlanmaz)."""
    sl, sr = row_extents(src_aff)
    tl, tr = row_extents(target)
    a = np.ones(512, np.float32)
    b = np.zeros(512, np.float32)
    ok = np.zeros(512, bool)
    for y in range(y0, y1):
        if np.isnan(sl[y]) or np.isnan(tl[y]) or tr[y] - tl[y] < 40:
            continue
        aa = (sr[y] - sl[y]) / (tr[y] - tl[y])
        if not .8 < aa < 1.25:
            continue
        a[y], b[y], ok[y] = aa, sl[y] - aa * tl[y], True
    ys = np.arange(512)
    if ok.sum() < 5:
        return a * 0 + 1, b * 0
    a = np.interp(ys, ys[ok], a[ok]).astype(np.float32)
    b = np.interp(ys, ys[ok], b[ok]).astype(np.float32)
    a = ndi.gaussian_filter1d(a, 10, mode='nearest')
    b = ndi.gaussian_filter1d(b, 10, mode='nearest')
    return a, b


def warp_map(g_alpha: np.ndarray, target: np.ndarray, band, stride=1):
    (sx, sy, tx, ty), iou = fit_affine(g_alpha, target, band[1], stride)
    ax = (XX - 256 - tx) / sx + 256
    ay = (YY - 256 - ty) / sy + 256
    aff_alpha = ndi.map_coordinates(g_alpha, [ay, ax], order=1) > 128
    a, b = row_stretch(aff_alpha, target, *band)
    wx = a[:, None] * XX + b[:, None]
    mx = (wx - 256 - tx) / sx + 256
    return mx, ay, sx, (sx, sy, tx, ty, iou)


# ---------------------------------------------------------------- renk/desen
def kmeans(x: np.ndarray, k: int, iters=30, seed=0):
    rng = np.random.default_rng(seed)
    c = x[rng.choice(len(x), k, replace=False)]
    for _ in range(iters):
        lab = ((x[:, None] - c[None]) ** 2).sum(-1).argmin(1)
        c = np.array([x[lab == i].mean(0) if (lab == i).any() else c[i] for i in range(k)])
    return c, lab


def albedo_pattern(g: np.ndarray, k=2):
    """Desenli kumaşın gölgesiz renk haritası: ince koyu konturları ayıkla, kalan kumaşı
    k renge ayır, konturun yerini en yakın kumaş rengiyle doldur. Gölgeyi poz verir.

    Çizimde şerit kenarları fırça izli (diş diş); şeritler yatay olduğu için etiket haritası
    yatayda geniş, dikeyde dar bulanıklaştırılıp eşiklenir: kenar düz ve keskin kalır.
    """
    a = ndi.binary_erosion(g[..., 3] > 200, iterations=3)
    L0 = lum(g[..., :3])
    dark = L0 < 62
    thin = dark & ~ndi.binary_opening(dark, iterations=3)
    good = a & ~thin
    px = g[..., :3][good]
    cent, _ = kmeans(px[:: 5], k)
    full = ((g[..., :3][..., None, :] - cent) ** 2).sum(-1).argmin(-1)
    pal = []
    for i in range(k):
        sel = g[..., :3][good & (full == i)]
        L = lum(sel)
        pal.append(np.median(sel[(L > np.percentile(L, 40)) & (L < np.percentile(L, 85))], 0))
    pal = np.array(pal, np.float32)
    _, (iy, ix) = ndi.distance_transform_edt(~good, return_indices=True)
    lab2 = full[iy, ix]
    votes = np.stack([ndi.gaussian_filter((lab2 == i).astype(np.float32), (2.2, 9)) for i in range(k)], -1)
    soft = votes / np.maximum(votes.sum(-1, keepdims=True), 1e-6)
    # yumuşak eşik: kenar 1-2 px kenar yumuşatması, dişler yok
    w = np.clip((soft - .5) * 2.2 + .5, 0, 1)
    w = w / np.maximum(w.sum(-1, keepdims=True), 1e-6)
    alb = (w[..., :, None] * pal[None, None]).sum(-2)
    return alb.astype(np.float32), pal


def flat_color(g: np.ndarray, sel: np.ndarray):
    px = g[..., :3][sel & (g[..., 3] > 200)]
    L = lum(px)
    return np.median(px[(L > np.percentile(L, 30)) & (L < np.percentile(L, 80))], 0).astype(np.float32)


def sleeve_box(g: np.ndarray, cfg: dict):
    if 'sleeve' in cfg:
        return cfg['sleeve']
    a = g[470:506, :, 3] > 200
    xl = int(np.where(a.any(0))[0].min())
    return (xl + 8, xl + 30, 470, 506)


def box_mask(box):
    x0, x1, y0, y1 = box
    m = np.zeros((512, 512), bool)
    m[y0:y1, x0:x1] = True
    return m


def periodic_profile(g: np.ndarray, x0, x1, y0, y1):
    """Ayaktaki kolun boyuna parlaklık profili (dilim gölgesi), ortalamaya göre oran."""
    strip = lum(g[y0:y1, x0:x1])
    al = g[y0:y1, x0:x1, 3] > 200
    p = np.array([strip[i][al[i]].mean() if al[i].any() else np.nan for i in range(len(strip))])
    p = np.interp(np.arange(len(p)), np.where(~np.isnan(p))[0], p[~np.isnan(p)])
    p = p / ndi.gaussian_filter1d(p, 25, mode='reflect')
    best, period = None, 30
    for P in range(16, len(p) // 2):
        d = np.abs(p[P:] - p[:-P]).mean()
        if best is None or d < best:
            best, period = d, P
    return p, period


def geodesic(region: np.ndarray, seeds: np.ndarray) -> np.ndarray:
    """Bölge içinde tohumlardan (8-komşu) en kısa yol uzaklığı; bölge dışı inf."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    idx = -np.ones(region.shape, np.int64)
    ys, xs = np.where(region)
    idx[ys, xs] = np.arange(len(ys))
    rows, cols, wts = [], [], []
    for dy, dx, d in ((0, 1, 1), (1, 0, 1), (1, 1, 1.4142), (1, -1, 1.4142)):
        y2, x2 = ys + dy, xs + dx
        ok = (y2 >= 0) & (y2 < 512) & (x2 >= 0) & (x2 < 512)
        j = np.full(len(ys), -1)
        j[ok] = idx[y2[ok], x2[ok]]
        ok = j >= 0
        rows.append(np.where(ok)[0]); cols.append(j[ok]); wts.append(np.full(ok.sum(), d))
    r, cc, ww = np.concatenate(rows), np.concatenate(cols), np.concatenate(wts)
    graph = coo_matrix((ww, (r, cc)), shape=(len(ys), len(ys))).tocsr()
    src = np.where(ndi.binary_dilation(seeds, iterations=1)[ys, xs])[0]
    out = np.full(region.shape, np.inf, np.float32)
    if not len(src):
        return out
    dist = dijkstra(graph, directed=False, indices=src, min_only=True)
    out[ys, xs] = dist
    return out


# ---------------------------------------------------------------- birleştirme
HAND_Y = 330  # bu satırın altındaki ten = el/kol; üstü boyun


def build(pose: str, gid: str, cfg: dict, base_entry: dict):
    pc = POSES[pose]
    base = cfg['base']
    body, skinB, c, front = base_layers(pose, base)
    if cfg['kind'] == 'orig':  # elle çizilmiş v2: yalnız maskeler
        cl = load(SRC / f'{pose}-{base}-cloth-mask.webp', 'L') / 255
        return None, None, skinB / 255, np.maximum(cl, c)
    refB = float(base_entry['clothRef'])
    band = pc['band'][base]
    arm = polygon(pc['arm'][base]) if base in pc['arm'] else np.zeros((512, 512), bool)
    armS = blur(arm.astype(np.float32), 2.5)

    donor = cfg.get('donor', cfg['src'])
    g = load(AV / f'clothes/{donor}.webp')
    mpath = AV / f'clothes/{cfg["src"]}_mask.webp'
    gm = load(mpath, 'L') / 255 if mpath.exists() else np.zeros((512, 512), np.float32)
    aB = body[..., 3] / 255
    target = (aB > .5) & (skinB < 128) & ~arm
    mx, my, scale, fit = warp_map(g[..., 3], target, band, cfg.get('fit_stride', 1))
    print(f'  {pose}/{cfg["src"]}: ölçek {fit[0]:.3f}x{fit[1]:.3f} kayma {fit[2]:.1f},{fit[3]:.1f} IoU {fit[4]:.3f}')
    if cfg['kind'] == 'pattern' or cfg.get('slices'):
        gx, gmx = extend_down(g), extend_down(gm)
    else:
        # Son kumaş şeridini uzat. Döngüyle doldurmak cep ve dikişleri tekrarlıyor.
        last_band = 470
        stretch = (511 - last_band) / max(511 - last_band, float(my.max()) - last_band)
        my = np.where(my > last_band, last_band + (my - last_band) * stretch, my)
        gx, gmx = g, gm

    def W(img):
        if img.ndim == 2:
            return ndi.map_coordinates(img, [my, mx], order=1, mode='nearest')
        return np.stack([ndi.map_coordinates(img[..., k], [my, mx], order=1, mode='nearest')
                         for k in range(img.shape[2])], -1)

    LB = lum(body[..., :3])
    frontA = front[..., 3] / 255
    hands = (skinB > 128) & (YY > HAND_Y)
    ring = ndi.binary_dilation(hands, iterations=3) & (LB < .6 * refB) & (aB > .5)
    top = np.maximum(frontA, blur((hands | ring).astype(np.float32), .6))

    # 1) Taban: pozun kumaşı giysinin (kol) rengiyle boyanır (gölge/kontur pozdan)
    kind = cfg['kind']
    blue = (g[..., 2] > g[..., 0] + 10) & (g[..., 3] > 128)
    sleeve_mask = 0.
    if kind == 'pattern':
        alb, _ = albedo_pattern(g)
        albedo = W(extend_down(alb))
    elif kind == 'overlay':  # salopet: altta sarı tişört
        under = ~ndi.binary_dilation(blue, iterations=3)
        albedo = np.broadcast_to(flat_color(g, under), (512, 512, 3)).copy()
    else:
        box = box_mask(sleeve_box(g, cfg))
        albedo = np.broadcast_to(flat_color(g, box), (512, 512, 3)).copy()
        if gm.max() > 0:
            sleeve_mask = float(np.median(gm[box & (g[..., 3] > 200)]))
    arms_cloth = ((frontA > .5) | arm) & (c > .3) & (aB > .5)
    sleeve_light = LB
    if base == 'hoodie':
        # Tabanın lastik örgüsünü bileğe taşımadan kol kıvrımlarını ve dış konturu koru.
        inside = ndi.binary_erosion(arms_cloth, iterations=2) & ~ring
        wrist = ndi.distance_transform_edt(~hands)
        blend = blur(inside.astype(np.float32), 1) * np.clip((28 - wrist) / 12, 0, 1)
        smooth = blur(LB * inside, 4) / np.maximum(blur(inside.astype(np.float32), 4), 1e-3)
        sleeve_light = LB * (1 - blend) + smooth * blend
    shade = sleeve_light / refB
    shade = np.where(shade > 1, 1 + .35 * (1 - np.exp(-(shade - 1) / .35)), shade)[..., None]

    mod = np.ones((512, 512), np.float32)
    if cfg.get('slices'):
        # Önkolda mont dilimleri: ayaktaki kolun boyuna profilinden dönem/derinlik; konum,
        # önkolun bilekten jeodezik uzaklığı (kol kıvrılsa da dilimler kola dik).
        bx = sleeve_box(g, cfg)
        prof, period = periodic_profile(g, bx[0], bx[1] + 10, 330, 512)
        P = max(14., period * scale * .72)  # önkol ayaktaki koldan ince: dilimler de sık
        depth = float(np.clip((prof.max() - prof.min()) * .4, .25, .4))
        s = geodesic(arms_cloth, ndi.binary_dilation(hands, iterations=4))
        on = np.isfinite(s)
        s = np.where(on, s, 0)
        cuff = 18
        fade = np.clip((s - cuff) / 6, 0, 1)
        u = np.mod((s - cuff) / P, 1)
        bulge = np.sin(np.pi * u) ** .4
        seam_px = np.minimum(u, 1 - u) * P
        m = (1 - depth + depth * 1.2 * bulge + .12 * np.exp(-((u - .42) / .14) ** 2)) \
            * (1 - .6 * np.exp(-(seam_px / 2.0) ** 2))
        mod = blur(np.where(on, 1 + (m - 1) * fade, 1).astype(np.float32), .7)
        print(f'    dilim dönemi {P:.1f} px (ayakta {period})')
    rec = albedo * shade * mod[..., None]
    peak = rec.max(-1, keepdims=True)
    rec = np.where(peak > 255, rec * 255 / np.maximum(peak, 1), rec)
    base_rgb = body[..., :3] * (1 - c[..., None]) + rec * c[..., None]

    # 2) Çizim katmanı
    ov = unpremul(W(premul(gx)))
    if kind == 'pattern':
        sel = np.zeros((512, 512), np.float32)
    elif kind == 'overlay':
        core = ndi.binary_fill_holes(ndi.binary_closing(blue, iterations=4))
        core = ndi.binary_opening(core, iterations=2)
        buckles = (g[..., 0] > 120) & (g[..., 2] < 90) & (g[..., 0] - g[..., 1] > 35) & (g[..., 3] > 128)
        lbl, nb = ndi.label(buckles)
        near = ndi.binary_dilation(core, iterations=6)
        for i in range(1, nb + 1):
            mm = lbl == i
            if mm.sum() < 900 and (mm & near).any():
                core |= ndi.binary_dilation(mm, iterations=1)
        sel = blur((ndi.binary_dilation(core, iterations=2) & (g[..., 3] > 30)).astype(np.float32), .7)
    else:
        sel = np.ones(gx.shape[:2], np.float32)
    w = np.clip(W(sel), 0, 1) * ov[..., 3] / 255
    w = w * (1 - top) * (1 - armS)
    inside = blur(ndi.binary_dilation(aB > .5, iterations=1).astype(np.float32), .6)
    w = np.where(YY > band[1] - 10, np.minimum(w, inside), w)
    if kind == 'full':
        w = w * np.clip(ndi.distance_transform_edt(top < .5) / 6, 0, 1)
    near_hand = np.exp(-ndi.distance_transform_edt(~(hands | ring)) / 10)
    sh = np.clip(blur(LB, 1.5) / np.maximum(blur(LB * c, 12) / np.maximum(blur(c, 12), 1e-3), 1), .55, 1)
    shadow = 1 - (1 - sh) * near_hand * (c > .5)
    ov_rgb = ov[..., :3] * shadow[..., None]

    # 3) Boyun: 'full' kıyafette omuz hizasının üstünde tabandan yalnız ten kalır
    keep = np.ones((512, 512), np.float32)
    if kind == 'full':
        neck = (skinB > 100)
        neck_soft = blur(ndi.binary_dilation(neck, iterations=1).astype(np.float32), .8)
        above = np.clip((pc['neck_y'][base] - YY) / 4 + .5, 0, 1)
        keep = 1 - above * (1 - neck_soft)
    aK = aB * keep

    out_a = w + aK * (1 - w)
    out_p = ov_rgb * w[..., None] + base_rgb * (aK * (1 - w))[..., None]
    out_rgb = out_p / np.maximum(out_a, 1e-4)[..., None]
    out = np.concatenate([out_rgb, out_a[..., None] * 255], -1)

    skin_out = skinB / 255 * (1 - w)
    if gm.max() > 0:
        base_cloth = c * (sleeve_mask if kind == 'full' else 1.)
        cloth_out = base_cloth * (1 - w) + np.clip(W(gmx), 0, 1) * w
    else:
        cloth_out = np.zeros_like(c)
    fr = out.copy()
    fr[..., 3] *= frontA
    if DEBUG.exists():
        dbg = np.zeros((512, 512, 3), np.uint8)
        dbg[..., 1] = (target * 255).astype(np.uint8)
        dbg[..., 0] = (np.clip(W(gx[..., 3]), 0, 255)).astype(np.uint8)
        Image.fromarray(dbg).save(DEBUG / f'warp-{pose}-{cfg["src"]}.png')
    return out, fr, skin_out, cloth_out


def dye(rgba, mask, ref, color):
    out = rgba.copy()
    l = lum(rgba[..., :3]) / ref
    m = mask[..., None]
    out[..., :3] = rgba[..., :3] * (1 - m) + np.clip(np.array(color, np.float32) * l[..., None], 0, 255) * m
    return out


def preview(entry: dict, path: Path, cloth_color=None, skin_color=None):
    """Kaba önizleme (kafa yok): gövde (+boya) + hayvan + ön kol."""
    bg = np.zeros((512, 512, 4), np.float32)
    bg[..., :3] = (225, 238, 225)
    bg[..., 3] = 255

    def over(dst, src):
        a = src[..., 3:4] / 255
        dst[..., :3] = dst[..., :3] * (1 - a) + src[..., :3] * a

    def L(k, mode='RGBA'):
        return load(AV / entry[k], mode)
    b, f = L('body'), L('front')
    if skin_color is not None:
        sm = L('skinMask', 'L') / 255
        b, f = dye(b, sm, entry['skinRef'], skin_color), dye(f, sm, entry['skinRef'], skin_color)
    if cloth_color is not None:
        cm = L('clothMask', 'L') / 255
        b, f = dye(b, cm, entry['clothRef'], cloth_color), dye(f, cm, entry['clothRef'], cloth_color)
    over(bg, b)
    over(bg, L('pet'))
    over(bg, L('detail'))
    over(bg, f)
    Image.fromarray(bg[230:512, 30:480, :3].astype(np.uint8)).save(path)


def garment_ref(gid: str):
    """Ayaktaki manifestteki boya ref'i (tintable değilse None)."""
    def walk(o):
        if isinstance(o, dict):
            if o.get('id') == gid:
                return o
            for v in o.values():
                r = walk(v)
                if r:
                    return r
        elif isinstance(o, list):
            for v in o:
                r = walk(v)
                if r:
                    return r
    item = walk(json.loads((AV / 'manifest.json').read_text()))
    return item.get('ref') if item and item.get('tintable') else None


def main(only: list[str]):
    mpath = POSE / 'manifest.json'
    original = mpath.read_text()
    manifest = json.loads(original)
    DEBUG.mkdir(exist_ok=True)
    for pose, pc in POSES.items():
        if only and any(o in POSES for o in only) and pose not in only:
            continue
        tpl = next(p for p in manifest['poses'] if p['animal'] == pc['animal'] and p['pose'] == pc['pose'])
        names = [o for o in only if o not in POSES]
        for gid, cfg in GARMENTS.items():
            if names and gid not in names and cfg['src'] not in names:
                continue
            if cfg['src'] == 'football' or (pose == 'palm' and cfg['src'] in PALM_ART):
                print(f'{pose} {gid}: ayrı çizim korundu')
                continue
            if not (AV / f"clothes/{cfg['src']}.webp").is_file() and not names:
                continue
            base_entry = tpl['garments'][f"clothes_{cfg['base']}"]
            body, front, skin, cloth = build(pose, gid, cfg, base_entry)
            stem = f"{pose}-{cfg['src'].replace('_', '-')}"
            files = {k: f'pose/v2/{stem}-{k}.webp' for k in ('body', 'skin-mask', 'cloth-mask', 'front')}
            save_mask(skin, AV / files['skin-mask'])
            save_mask(cloth, AV / files['cloth-mask'])
            if cfg['kind'] == 'orig':
                entry = base_entry
            else:
                save_rgba(body, AV / files['body'])
                save_rgba(front, AV / files['front'])
                ref = garment_ref(gid)
                old = tpl['garments'].get(gid, {})
                entry = {
                    'body': files['body'],
                    'skinMask': files['skin-mask'],
                    'clothMask': files['cloth-mask'],
                    'skinRef': base_entry['skinRef'],
                    # boyanmayan kıyafette maske siyah; ref yalnız doğrulayıcı için (>0)
                    'clothRef': ref if ref else 100,
                    'front': files['front'],
                    'pet': base_entry['pet'],
                    'detail': base_entry['detail'],
                    'petRect': base_entry['petRect'],
                    'frontSkinMask': files['skin-mask'],
                    'frontClothMask': files['cloth-mask'],
                }
                if 'reaction' in base_entry:
                    entry['reaction'] = base_entry['reaction']
                if 'reaction' in old:
                    entry['reaction'] = old['reaction']
            tpl['garments'][gid] = entry
            preview(entry, DEBUG / f'{stem}.png', skin_color=(120, 72, 45))
            if garment_ref(gid):
                preview(entry, DEBUG / f'{stem}-kirmizi.png', (200, 50, 50), (120, 72, 45))
            print(f'{pose} {gid}: yazıldı')
    if manifest != json.loads(original):
        mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main(sys.argv[1:])

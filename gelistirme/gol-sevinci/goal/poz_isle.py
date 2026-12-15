#!/usr/bin/env python3
"""Gol sevinci pozları: ham ImageGen çizimini avatar tuvaline hizala, katmanlara ayır, formaları baskıla.

  ham/{poz}.png  (gri kel kafa + boyun, mavi antrenman forması, şeftali kol/el)
  -> public/av/goal/{poz}/arms.webp      ten (gri, ref=190, konturlar dahil), en üst katman
  -> public/av/goal/{poz}/basic.webp     mavi antrenman forması (yalnız kumaş)
  -> public/av/goal/{poz}/{oyuncu}.webp  desen + arma + isim + numara basılmış kumaş

Hizalama: yalnız tekdüze ölçek + öteleme (döndürme/esnetme yok). İki iris merkezi
base_oval_small.webp'teki iris merkezlerine oturtulur; kafa tepesi yalnız kontrol için ölçülür.
Çalıştır: gelistirme/.venv/bin/python gelistirme/gol-sevinci/goal/uret_goal.py poz [poz_adı ...]
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import uret_goal as U

ARA = U.CACHE / "poz"


# ---------------------------------------------------------------- renk sınıfları

def hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = np.where(mx > 1e-3, (mx - mn) / np.maximum(mx, 1e-3), 0)
    return mx, mn, sat


def goz_merkez(rgba, alt_y):
    """İki gözün merkezi (x,y) ve alanları: koyu+doygun iris/kontur lekesi, her yarıdan en büyüğü."""
    rgb, A = rgba[..., :3], rgba[..., 3]
    r, b = rgb[..., 0], rgb[..., 2]
    mx, mn, sat = hsv(rgb)
    L = U.lum(rgb)
    m = (A > .5) & (sat > .3) & (L < .5) & (r > b)
    m[alt_y:] = False
    m = ndi.binary_opening(m, iterations=1 if rgba.shape[0] <= 512 else 3)
    lab, n = ndi.label(m)
    if n < 2: raise RuntimeError("göz bulunamadı")
    al = ndi.sum(m, lab, range(1, n + 1))
    cm = np.array([ndi.center_of_mass(m, lab, i + 1) for i in range(n)])
    xs = cm[:, 1]; buyuk = al > al.max() * .3
    orta = (xs[buyuk].min() + xs[buyuk].max()) / 2
    c, alan = [], []
    for yan in (xs < orta, xs >= orta):
        idx = np.nonzero(yan)[0]
        i = idx[np.argmax(al[idx])]
        c.append((cm[i, 1], cm[i, 0])); alan.append(float(al[i]))
    return np.array(c), alan


def tepe(rgba, x0, x1):
    return int(np.nonzero((rgba[..., 3] > .5)[:, x0:x1].any(1))[0].min())


def sinifla(rgba):
    """0 boş, 1 gri (kafa/boyun), 2 mavi kumaş, 3 ten, 4 kontur/diğer -> son olarak 4 dağıtılır."""
    rgb, A = rgba[..., :3], rgba[..., 3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn, sat = hsv(rgb)
    L = U.lum(rgb)
    var = A > .04
    # mavi kumaş; boyunla arasındaki açık, soluk geçiş pikselleri kumaş sayılmaz (yakada açık çizgi olmasın)
    mavi = var & (b > r + .12) & (b > g + .06) & ((sat > .3) | (L < .3))
    ten = var & ~mavi & (r > b + .14) & (r >= g) & (L > .42) & (sat > .14)
    # boyun yaka içinde gölgede koyulaşır (L ~.2): o da gri sayılır; kontur (L<.18) sayılmaz
    gri = var & ~mavi & ~ten & (sat < .13) & (L > .18)
    return var, gri, mavi, ten, L


# yildiz, ham 1254 px koordinatları. EL: el + kol dış hattı (kontur dahil). ONKOL: dirsekten bilek çizgisine.
YILDIZ_EL = [
    (610,627),(627,622),(644,625),(653,637),(659,655),(668,683),(676,720),(682,762),(693,759),(711,762),(721,779),
    (741,777),(758,789),(764,807),(793,796),(827,781),(860,762),(879,763),(886,777),(883,789),(843,813),(810,835),
    (782,860),(850,854),(917,834),(983,811),(1050,794),(1100,789),(1152,796),(1202,819),(1228,853),(1235,880),
    (1228,907),(1203,942),(1152,969),(1090,993),(1004,1012),(989,966),(917,964),(830,967),(781,975),(760,973),
    (729,988),(739,994),(756,1020),(761,1048),(751,1060),(732,1056),(708,1032),(676,1014),(642,1008),(594,1003),
    (562,1010),(529,1030),(501,1048),(485,1048),(475,1036),(479,1012),(498,985),(526,965),(503,966),(476,960),
    (459,950),(400,952),(330,955),(262,956),(252,995),(241,1012),(199,996),(142,976),(81,948),(47,926),(27,895),
    (22,867),(31,841),(65,810),(98,792),(140,786),(200,790),(268,807),(334,829),(401,839),(448,840),(413,818),
    (374,786),(365,767),(375,756),(390,754),(428,767),(461,784),(490,797),(499,783),(532,753),(552,748),(563,749),
    (576,716),(599,666)]
YILDIZ_ONKOL = [
    [(453,840),(445,865),(441,890),(442,915),(446,935),(452,951),(400,947),(330,950),(250,955),(165,955),(120,945),
     (75,925),(40,893),(10,882),(10,770),(300,780),(360,815),(430,837)],
    [(777,864),(789,890),(794,920),(788,950),(776,976),(830,962),(917,959),(1000,962),(1067,959),(1120,946),
     (1185,920),(1222,890),(1250,880),(1250,770),(1000,770),(900,820),(830,852)]]
# uzun kollu içlik: formanın kendi renginden (Juventus beyaz/açık gri); basic = mavi antrenman formasına açık gri
INCLIK = dict(basic="#dfe2e6", icardi="#a9062f", yildiz="#e9e9e5", yamal="#1d4f9c", trossard="#f1f0eb",
              messi="#1d4f9c", ronaldo="#e6e5e1", neymar="#1d4f9c", mbappe="#e9e9e6")
INCLIK["vlahovic"] = INCLIK["yildiz"]


def el_okunur(L, el, k):
    """Küçük ekranda el okunurluğu: ham çizimin kendi koyu çizgileri (avuç örtüşme sınırı, katlı
    parmak konturları, parmak araları) koyulaştırılıp çıktıda ~1.5 px kalınlığa getirilir; yerel
    gölgeler derinleştirilir. Yeni çizgi eklenmez: yalnız ham çizgi/gölge izleri güçlenir."""
    r = max(1, int(round(.75 / k)))                       # çıktıda ~1.5 px çizgi -> ham yarıçapı
    kapali = ndi.grey_closing(L, size=(9, 9))
    cizgi = np.clip((kapali - L - .07) / .2, 0, 1) ** 1.3  # ince koyu çizgi gücü; soluk avuç kırışığı zayıf kalır
    cizgi = ndi.gaussian_filter(cizgi, .8)
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    cizgi = ndi.grey_dilation(cizgi, footprint=(xx * xx + yy * yy) <= r * r)
    golge = np.clip(ndi.gaussian_filter(L, 3 / k) - L, 0, .25)  # parmak arası / avuç altı gölgesi
    Ly = L * (1 - .62 * cizgi) - 1.1 * golge
    w = ndi.gaussian_filter(el.astype(np.float32), 1.5)    # el dışında değişiklik yok
    return np.clip(L * (1 - w) + np.minimum(Ly, L) * w, 0, 1)


def katmanla(rgba, poz=None):
    var, gri, mavi, ten, L = sinifla(rgba)
    # ten: kollara bağlı büyük parçalar (göz çevresindeki şeftali far / yanak dahil edilmez)
    lab, n = ndi.label(ten)
    al = ndi.sum(ten, lab, range(1, n + 1))
    buyuk = np.isin(lab, 1 + np.nonzero(al > al.max() * .08)[0]) if n else ten
    ten_ana = buyuk
    if poz == "yildiz":
        # renk eşiği gölgeli ten ve çizgileri kaçırıyor: dış hattın içindeki forma/gri olmayan her piksel koldur
        h, w = L.shape
        P = ndi.binary_dilation(U.poly(YILDIZ_EL, w, h) > .5)
        ten_ana = P & var & ~mavi & ~gri
        lab, n = ndi.label(ndi.binary_fill_holes(ten_ana) & ~ten_ana & var & ~mavi)
        if n: ten_ana |= np.isin(lab, 1 + np.nonzero(ndi.sum(lab > 0, lab, range(1, n + 1)) <= 300)[0])
        # başıboş kırıntı (baş konturu, forma kenarı) kalmasın
        lab, n = ndi.label(ten_ana)
        if n: ten_ana = np.isin(lab, 1 + np.nonzero(ndi.sum(ten_ana, lab, range(1, n + 1)) >= 100)[0])
    # kafa gövdesi: en büyük gri parça; delikleri (göz, kaş, ağız, burun) doldurulur
    labg, ng = ndi.label(gri)
    ag = ndi.sum(gri, labg, range(1, ng + 1))
    kafa = labg == (1 + int(np.argmax(ag)))
    kafa_dolu = ndi.binary_fill_holes(kafa | ten_ana) & ~ten_ana
    kafa_dolu = ndi.binary_closing(kafa_dolu | kafa, iterations=6) & ~ten_ana
    # kontur ve geri kalan pikseller en yakın sınıfa; öncelik: ten > kumaş > kafa
    diger = var & ~ten_ana & ~mavi & ~kafa_dolu
    d_t = ndi.distance_transform_edt(~ten_ana)
    d_m = ndi.distance_transform_edt(~mavi)
    d_k = ndi.distance_transform_edt(~kafa_dolu)
    sinir = 7  # px (tam çözünürlük): kontur kalınlığı
    ten_k = diger & (d_t <= sinir) & (d_t <= d_m + 2) & (d_t <= d_k + 2)
    mavi_k = diger & ~ten_k & (d_m <= sinir) & (d_m <= d_k) & (L < .5)  # yalnız koyu kontur; boyun konturu kumaşa geçmesin
    kol = ten_ana | ten_k
    kumas = mavi | mavi_k
    kolluk = np.zeros_like(kol)
    if poz == "yildiz":
        kol = ten_ana
        h, w = L.shape
        onkol = np.maximum.reduce([U.poly(p, w, h) for p in YILDIZ_ONKOL]) > .5
        kolluk = kol & onkol
        kol = kol & ~kolluk
        # el/üst kol altına 4 px uzayan taban: küçültmede katman kenarında saydam dikiş kalmaz
        kolluk |= ndi.binary_dilation(kolluk, iterations=4) & kol
        kumas = kumas | (ndi.binary_dilation(kumas, iterations=4) & kol) | kolluk
    return dict(kol=kol, kumas=kumas, kolluk=kolluk, kafa=kafa_dolu | gri, L=L)


def donustur(a, k, tx, ty, bilinear=True):
    """Tekdüze ölçek k + öteleme; çıktı 512x512. a: HxWxC (premultiplied verilmeli)."""
    inv = (1 / k, 0, -tx / k, 0, 1 / k, -ty / k)
    kanallar = []
    for c in range(a.shape[2]):
        im = Image.fromarray(a[..., c].astype(np.float32), "F")
        # küçültmede yumuşatma: önce kutu filtresi
        if k < .75:
            f = int(round(1 / k))
            im = im.resize((im.width // f, im.height // f), Image.BOX)
            kk = k * f
            inv2 = (1 / kk, 0, -tx / kk, 0, 1 / kk, -ty / kk)
            im = im.transform((512, 512), Image.AFFINE, inv2, Image.BILINEAR)
        else:
            im = im.transform((512, 512), Image.AFFINE, inv, Image.BILINEAR)
        kanallar.append(np.asarray(im))
    return np.dstack(kanallar)


BASE_GOZ = None


def hizala(poz):
    """Göz çiftinden tekdüze ölçek + öteleme. Döner: dönüşüm + güven bilgisi."""
    global BASE_GOZ
    if BASE_GOZ is None:
        base = U.rgba(U.AV / "base/base_oval_small.webp")
        eb, ab = goz_merkez(base, 260)
        BASE_GOZ = (eb, ab, tepe(base, 236, 276))
    eb, ab, btepe = BASE_GOZ
    ham = U.rgba(U.HAM / f"{poz}.png")
    eh, ah = goz_merkez(ham, int(ham.shape[0] * .5))
    k = np.linalg.norm(eb[1] - eb[0]) / np.linalg.norm(eh[1] - eh[0])
    t = eb.mean(0) - k * eh.mean(0)
    cx = int(eh.mean(0)[0])
    alan_orani = sum(ah) * k * k / sum(ab)          # 1 civarı: göz açık; düşükse el gözü örtüyor
    return dict(poz=poz, k=float(k), t=t, goz_ham=eh, goz_base=eb, alan_orani=float(alan_orani),
                tepe_ham=tepe(ham, cx - 30, cx + 30), tepe_base=btepe)


def donusumler(pozlar):
    """Eli gözü örten pozda (alan oranı < .9) aynı kafa tepesine sahip temiz pozların dönüşümü kullanılır."""
    h = {p: hizala(p) for p in pozlar}
    temiz = [v for v in h.values() if v["alan_orani"] > .9]
    for v in h.values():
        v["kaynak"] = "goz"
        if v["alan_orani"] > .9: continue
        es = [w for w in temiz if abs(w["tepe_ham"] - v["tepe_ham"]) <= 3 and abs(w["goz_ham"][:, 1].mean() - v["goz_ham"][:, 1].mean()) < 40]
        if not es: raise RuntimeError(f"{v['poz']}: göz örtülü ve eşleşen temiz poz yok")
        v["k"] = float(np.median([w["k"] for w in es])); v["t"] = np.median([w["t"] for w in es], axis=0)
        v["kaynak"] = "temiz pozlardan (göz örtülü): " + ",".join(w["poz"] for w in es)
    return h


def isle(poz, cfg, h, ortak_katmanlar=True):
    ham = U.rgba(U.HAM / f"{poz}.png")
    k, (tx, ty) = h["k"], h["t"]
    kat = katmanla(ham, poz)
    A = ham[..., 3]
    rgb = ham[..., :3]
    goz_hiza = h["goz_ham"] * k + np.array([tx, ty])
    rapor = dict(poz=poz, olcek=round(k, 4), oteleme=[round(float(tx), 1), round(float(ty), 1)], kaynak=h["kaynak"],
                 goz_alan_orani=round(h["alan_orani"], 3), goz_hata_px=round(float(np.abs(goz_hiza - h["goz_base"]).max()), 2),
                 kafa_tepe_hiza=round(k * h["tepe_ham"] + ty, 1), base_tepe=h["tepe_base"])

    def katman(maske, renk):
        a = (maske * A).astype(np.float32)
        pm = np.dstack([renk * a[..., None], a])
        o = donustur(pm, k, tx, ty)
        al = o[..., 3]
        c = np.where(al[..., None] > 1e-4, o[..., :3] / np.maximum(al[..., None], 1e-4), 0)
        return np.dstack([np.clip(c, 0, 1), np.clip(al, 0, 1)])

    # kol: gri, ref=190 (render.ts: dyed = renk * lum / ref)
    L = kat["L"]
    m_ten = float(np.median(L[kat["kol"] & (L > .45)]))
    Le = el_okunur(L, kat["kol"], k) if poz == "yildiz" else L
    gri = np.clip(Le * (U.SKIN_REF / 255) / m_ten, 0, 1)
    kol = katman(kat["kol"], np.dstack([gri] * 3))
    if poz == "yildiz":
        # önkol yüzeyi: kaynak gölge/çizgileriyle düz içlik (basic rengi; oyuncu rengi baskıda)
        ic = np.broadcast_to(U.hexrgb(INCLIK["basic"]), rgb.shape)
        m_kol = float(np.median(L[kat["kolluk"] & (L > .45)]))
        rgb = np.where(kat["kolluk"][..., None], U.golgele(ic, L, m_kol, guc=1.15, parla=.25), rgb)
    kumas = katman(kat["kumas"], rgb)
    # kumaş gölge haritası: tam boyda L, aynı dönüşüm
    Lk = katman(kat["kumas"], np.dstack([L] * 3))[..., 0]
    od = U.OUT / poz
    if ortak_katmanlar:
        U.kaydet(kol, od / "arms.webp")
        U.kaydet(kumas, od / "basic.webp")
    ARA.mkdir(parents=True, exist_ok=True)
    np.save(ARA / f"{poz}_L.npy", Lk)
    if poz == "yildiz":
        # kumaş içindeki kolluk payı: baskıda desen bu bölgeye basılmaz
        pay = katman(kat["kolluk"], np.ones_like(rgb))[..., 3] / np.maximum(kumas[..., 3], 1e-4)
        np.save(ARA / f"{poz}_kolluk.npy", np.clip(pay, 0, 1))
    rapor["ten_ortanca_L"] = round(m_ten, 3)
    return rapor, kol, kumas, Lk


# ---------------------------------------------------------------- baskı

def baskila(poz, cfg, kumas, Lk, oyuncular=U.OYUNCULAR):
    al = kumas[..., 3]
    kumas_m = al > .5
    kolluk = np.load(ARA / f"{poz}_kolluk.npy") if poz == "yildiz" else 0
    m0 = float(np.median(Lk[kumas_m & (Lk > .05) & (kolluk < .5)]))
    m_kol = float(np.median(Lk[kumas_m & (kolluk > .5) & (Lk > .45)])) if poz == "yildiz" else m0
    Ls = ndi.gaussian_filter(Lk, .7)
    ks = U.poly(cfg["kol_sol"]) if cfg.get("kol_sol") else np.zeros((512, 512), np.float32)
    kg = U.poly(cfg["kol_sag"]) if cfg.get("kol_sag") else np.zeros((512, 512), np.float32)
    yaka = yaka_maske(poz, cfg, kumas, Lk, m0)
    is_ = [{"tur": "desen", "id": oy, "tr": cfg["tr"], "out": str(ARA / f"{poz}_{oy}.png")} for oy in oyuncular]
    is_ += [{"tur": "baski", "id": oy, "out": str(ARA / f"{poz}_{oy}_baski.png"), **cfg["baski"]} for oy in oyuncular]
    U.svg_isleri(is_, meta=True)
    meta = json.loads((U.CACHE / "meta.json").read_text())
    # kontur: kumaş içindeki çok koyu pikseller boyanmaz
    kontur = np.clip((.10 - Lk) / .06, 0, 1) * (Lk < m0 * .55)
    boya = (1 - kontur) * (1 - kolluk)
    for oy in oyuncular:
        f = meta[oy]
        dg, dks, dkg = (U.rgba(ARA / f"{poz}_{oy}_{x}.png")[..., :3] for x in ("govde", "ks", "kg"))
        desen = dg * (1 - ks - kg)[..., None] + dks * ks[..., None] + dkg * kg[..., None]
        yc = np.broadcast_to(U.hexrgb(f["yaka"][0]), desen.shape)
        desen = desen * (1 - yaka[..., None]) + yc * yaka[..., None]
        out = kumas[..., :3].copy()
        w = boya[..., None]
        out = out * (1 - w) + U.golgele(desen, Ls, m0) * w
        bas = U.rgba(ARA / f"{poz}_{oy}_baski.png")
        out = U.bask_ust(out, boya * (1 - ks) * (1 - kg) * (1 - yaka) * kumas_m, bas, Ls, m0)
        if poz == "yildiz":
            # içlik: formaya uygun renk, kaynak gölgesiyle
            ic = np.broadcast_to(U.hexrgb(INCLIK[oy]), out.shape)
            kw = kolluk[..., None]
            out = out * (1 - kw) + U.golgele(ic, Lk, m_kol, guc=1.15, parla=.25) * kw
        U.kaydet(np.dstack([out, al]), U.OUT / poz / f"{oy}.webp")


def yaka_maske(poz, cfg, kumas, Lk, m0):
    """Yaka bandı: çokgen yalnız arama alanı; bant = boyun deliğine değen, koyu konturla
    çevrili kumaş parçası (omuz kumaşı bandın alt/yan konturuyla ayrılır)."""
    if not cfg.get("yaka"): return np.zeros((512, 512), np.float32)
    P = ndi.binary_dilation(U.poly(cfg["yaka"]) > .5, iterations=6)
    fab = kumas[..., 3] > .5
    koyu = Lk < m0 * .6
    R = fab & ~koyu & P
    lab, n = ndi.label(R)
    delik = (kumas[..., 3] < .5) & P
    delik[:300] = False
    temas = np.unique(lab[ndi.binary_dilation(delik, iterations=3) & R])
    yaka = np.isin(lab, temas[temas > 0])
    # çok büyük parça = kontur kopuk, bant omuza taşmış -> güvenli tarafta kal: çokgenle sınırla
    if yaka.sum() > (U.poly(cfg["yaka"]) > .5).sum() * 1.15:
        print(f"  uyarı {poz}: yaka konturu kopuk, çokgen kullanıldı")
        yaka = (U.poly(cfg["yaka"]) > .5) & fab
    # bant kenarındaki konturlar da yaka rengiyle (koyu gölgeyle) boyanır: gövde rengi kenarda benek yapmasın
    yaka = (ndi.binary_dilation(yaka, iterations=1) | (ndi.binary_dilation(yaka, iterations=3) & (Lk < m0 * .8))) & fab
    return ndi.gaussian_filter(yaka.astype(np.float32), .5) * fab


# ---------------------------------------------------------------- kontrol

def izgara(poz):
    """Hizalanmış katmanlar + koordinat ızgarası (yapılandırma ayarı için)."""
    base = Image.open(U.AV / "base/base_oval_small.webp").convert("RGBA")
    c = Image.new("RGBA", (512, 512), (225, 238, 225, 255)); c.alpha_composite(base)
    c.alpha_composite(Image.open(U.OUT / poz / "basic.webp").convert("RGBA"))
    c.alpha_composite(Image.open(U.OUT / poz / "arms.webp").convert("RGBA"))
    big = c.resize((1024, 1024), Image.NEAREST); d = ImageDraw.Draw(big)
    for v in range(0, 512, 20):
        col = (255, 0, 0, 255) if v % 100 == 0 else (255, 0, 0, 70)
        d.line([(v * 2, 0), (v * 2, 1024)], fill=col); d.line([(0, v * 2), (1024, v * 2)], fill=col)
        if v % 100 == 0: d.text((v * 2 + 2, 2), str(v), fill=(0, 0, 0, 255)); d.text((2, v * 2 + 2), str(v), fill=(0, 0, 0, 255))
    U.KONTROL.mkdir(exist_ok=True); big.save(U.KONTROL / f"izgara_{poz}.png")


def kafa_boyun_kirp():
    """Uygulamanın tutacağı kafa+boyun: base'in boyun (x220..292, y325..365) üstü."""
    base = U.rgba(U.AV / "base/base_oval_small.webp")
    m = np.zeros((512, 512), np.float32); m[:325] = 1; m[325:366, 220:293] = 1
    base[..., 3] *= m
    return Image.fromarray((base * 255).astype(np.uint8), "RGBA")


def poz_pafta(poz, ten="#f1c27d"):
    """Uygulamadaki gibi: kafa+boyun, forma, en üstte boyanmış kol."""
    kb = kafa_boyun_kirp()
    kol = U.rgba(U.OUT / poz / "arms.webp")
    c = U.hexrgb(ten)
    boyali = np.dstack([np.clip(c * U.lum(kol[..., :3])[..., None] * 255 / U.SKIN_REF, 0, 1), kol[..., 3]])
    kol_im = Image.fromarray((boyali * 255).astype(np.uint8), "RGBA")
    adlar = ["basic"] + U.OYUNCULAR
    S = 300; im = Image.new("RGBA", (5 * S, 2 * S + 30), (232, 240, 232, 255)); d = ImageDraw.Draw(im)
    for i, a in enumerate(adlar):
        t = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
        t.alpha_composite(kb)
        t.alpha_composite(Image.open(U.OUT / poz / f"{a}.webp").convert("RGBA"))
        t.alpha_composite(kol_im)
        x, y = (i % 5) * S, (i // 5) * (S + 15)
        im.alpha_composite(t.resize((S, S), Image.LANCZOS), (x, y))
        d.text((x + 6, y + S - 2), a, fill=(0, 0, 0, 255))
    im.save(U.KONTROL / f"poz_{poz}.png")


# ---------------------------------------------------------------- yapılandırma

CFG = json.loads((Path(__file__).with_name("poz_ayar.json")).read_text(encoding="utf-8")) \
    if Path(__file__).with_name("poz_ayar.json").exists() else {}


def hepsi(pozlar=None, oyuncular=U.OYUNCULAR):
    pozlar = pozlar or [p for p in U.POZLAR if (U.HAM / f"{p}.png").exists()]
    ortak_katmanlar = oyuncular == U.OYUNCULAR
    raporlar = []
    hz = donusumler([p for p in U.POZLAR if (U.HAM / f"{p}.png").exists()])
    for poz in pozlar:
        cfg = CFG.get(poz, {})
        rapor, kol, kumas, Lk = isle(poz, cfg, hz[poz], ortak_katmanlar)
        if ortak_katmanlar:
            izgara(poz)
        if cfg.get("baski"):
            baskila(poz, cfg, kumas, Lk, oyuncular)
            if ortak_katmanlar:
                poz_pafta(poz)
            rapor["baski"] = "tamam"
        else:
            rapor["baski"] = "poz_ayar.json yok"
        raporlar.append(rapor); print(json.dumps(rapor, ensure_ascii=False))
    if not ortak_katmanlar:
        return
    # yalnız bazı pozlar işlendiyse diğerlerinin rapor satırları korunur
    rp = U.KONTROL / "hiza_rapor.json"
    eski = json.loads(rp.read_text()) if rp.exists() else []
    yeni = {r["poz"]: r for r in raporlar}
    birlesik = [yeni.pop(r["poz"], r) for r in eski] + list(yeni.values())
    rp.write_text(json.dumps(birlesik, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    hepsi(sys.argv[1:] or None)

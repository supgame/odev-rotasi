"""Baş birleştirici verisi: şapka oturma/örtme tanımları, saç hacmi ve türetilmiş maskeler.

Tek tablo burada (SAPKA, SAC); betik çizimlerden ölçer ve şunları yazar:
  public/av/hat/<ad>_cut.webp      şapka altında kalan saçın silineceği bölge (alfa), şapkanın kendi tuvalinde
  public/av/hair/afro_fill_fit.*   yanakta düz kesik bitmeyen afro dolgusu
  manifest.json hair/hat öğelerine  "fit" alanı (sınıf, yerleşim, tepe profili, kesim maskesi)
head.ts bu "fit" alanlarını okur; yeni şapka/saç eklenince tabloya bir satır eklemek ve betiği çalıştırmak yeter.

Çalıştır: gelistirme/.venv/bin/python3 gelistirme/avatar_uretim/bas/uret.py
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import sapka_otur

ROOT = Path(__file__).resolve().parents[3]
AV = ROOT / 'public' / 'av'
N = 512

# Şapka sınıfları:
#   top  : saçın ÜSTÜNE oturur (taç). Saç tam kalır, hiçbir şey kesilmez.
#   brim : siperlikli/kenarlı. Düz saç şapka gövdesinin içinde (oturma çizgisinin üstünde) kalır, altı tam görünür.
#   wrap : başı saran (bere, kulaklı, hayvan kulaklı, pilot). Düz saç aynı kuralla; hacimli saç sıkışıp altından taşar.
# place: şapkanın başa göre yerleşimi (render.ts ölçeği: merkezden ölçek + kaydırma, 512 px).
# hang : sarkan parçalar (kulaklık, yan kanat) oturma çizgisini bu kadar pikselden fazla aşağı çekmez.
SAPKA = {
    'cap': dict(kind='brim'),
    'bucket': dict(kind='brim'),
    'cowboy': dict(kind='brim', place=dict(dy=-13)),
    'pirate': dict(kind='brim', place=dict(dy=-13)),
    'wizard': dict(kind='brim'),
    'pom': dict(kind='wrap'),
    'earflap': dict(kind='wrap', flaps=True),
    'cat': dict(kind='wrap'),
    'bear': dict(kind='wrap'),
    'pilot': dict(kind='wrap', flaps=True),
    'crown': dict(kind='top', place=dict(scale=0.85, dy=-24)),
}
SAPKA2 = {
    'beret': dict(kind='wrap', scarf_dy=-7),
    'straw': dict(kind='brim', scarf_dy=-6),
    'bow_band': dict(kind='top'),
    'flower_crown': dict(kind='top', place=dict(scale=1.12, dy=15)),
    'party': dict(kind='top', perch=True),
    'chef': dict(kind='wrap', place=dict(scale=1.49, scaleY=1.11, dy=7)),
    'fire': dict(kind='brim'),
    'grad': dict(kind='wrap', flaps=True, scarf_dy=-4, place=dict(scale=1.16, scaleY=1.04)),
    'viking': dict(kind='wrap'),
    'bunny': dict(kind='wrap', scarf_dy=-6),
    'bike': dict(kind='wrap', flaps=True),
    'sailor': dict(kind='wrap'),
}
HANG = 26        # oturma çizgisi, şapkanın orta alt kenarından en fazla bu kadar aşağı iner
OVERLAP = 3      # saç, şapka kenarının bu kadar altına (içine) kadar silinir; kenarda boşluk kalmaz
SLOPE = 1.25     # şapka genişliğinin dışında oturma çizgisi dışa doğru bu eğimle iner (basamak yerine yumuşak omuz)

# Saç hacmi: şapka sınıfına göre davranış.
#   tuck : oturma çizgisinin üstü silinir (şapkanın içinde kalır), altı tam.
#   puff : hiçbir şey silinmez; şapkanın tepesinden çıkmasın diye dikeyde sıkıştırılır (yanlardan taşar).
#   cover: örtü (başörtüsü); hiç dokunulmaz, şapka üstüne oturur.
# min_squash: şapkanın iki yanında görünmesi gereken topuzların en küçük dikey ölçeği.
SAC = {
    'short': dict(brim='tuck', wrap='tuck'),
    'ponytail': dict(brim='tuck', wrap='tuck'),
    'curly': dict(brim='tuck', wrap='tuck'),
    'afro': dict(brim='puff', wrap='puff'),
    'straight_long': dict(brim='tuck', wrap='tuck'),
    'bob': dict(brim='tuck', wrap='tuck'),
    'bun': dict(brim='tuck', wrap='tuck'),
    'braids': dict(brim='tuck', wrap='tuck'),
    'space_buns': dict(brim='puff', wrap='tuck', min_squash=0.92),
    'wavy_long': dict(brim='tuck', wrap='tuck'),
    'bangs_long': dict(brim='tuck', wrap='tuck'),
    'spiky': dict(brim='tuck', wrap='tuck'),
    'side_part': dict(brim='tuck', wrap='tuck'),
    'headscarf': dict(brim='cover', wrap='cover'),
    'buzz': dict(brim='tuck', wrap='tuck', under_hat=True),
    'fringe': dict(brim='tuck', wrap='tuck', under_hat=True),
    'quiff': dict(brim='tuck', wrap='tuck', under_hat=True),
    'mohawk': dict(brim='tuck', wrap='tuck', under_hat=True),
    'messy': dict(brim='tuck', wrap='tuck', under_hat=True),
    'wavy_medium': dict(brim='tuck', wrap='tuck', under_hat=True),
    'pigtails': dict(brim='tuck', wrap='tuck', under_hat=True),
    'half_up': dict(brim='tuck', wrap='tuck', under_hat=True),
    'curly_long': dict(brim='tuck', wrap='tuck', under_hat=True),
}
PROFILE_STEP = 8  # tepe profili: her 8 px sütunda ilk dolu satır (512 = boş)


def alpha(path):
    return np.asarray(Image.open(AV / path).convert('RGBA'), dtype=np.float32)[..., 3] / 255


def profile(a):
    out = []
    for x in range(0, N, PROFILE_STEP):
        col = a[:, x:x + PROFILE_STEP].max(1)
        ys = np.where(col > 0.5)[0]
        out.append(int(ys[0]) if len(ys) else N)
    return out


def visible_top(hair_alpha, cut, place):
    """Şapka kesiminden sonra kalan ön saçın ilk dolu satırı."""
    scale = place.get('scale', 1)
    w, h = round(N * scale), round(N * place.get('scaleY', scale))
    moved = Image.new('L', (N, N))
    moved.paste(cut.resize((w, h), Image.Resampling.LANCZOS),
                (round((N - w) / 2 + place.get('dx', 0)), round((N - h) / 2 + place.get('dy', 0))))
    top = np.flatnonzero((hair_alpha * (1 - np.asarray(moved) / 255) > 0.5).any(1))
    return int(top[0]) if top.size else N


def seat_line(a, flaps):
    """Her sütunda şapkanın oturduğu satır (şapkanın kendi tuvalinde)."""
    solid = a > 0.5
    cols = np.where(solid.any(0))[0]
    L, R = int(cols[0]), int(cols[-1])
    bottom = np.full(N, -1.0)
    for x in range(L, R + 1):
        ys = np.where(solid[:, x])[0]
        if len(ys):
            bottom[x] = ys[-1]
    mid = np.median(bottom[N // 2 - 16:N // 2 + 16])
    limit = mid + HANG
    if flaps:
        # Kulak koruyucusunun alt kenarı saçın oturma hattı değildir.
        # Şapka kenarında eğimi sürdürerek uzun saçta düz omuz oluşmasını önle.
        distance = np.abs(np.arange(N) - N / 2)
        limit = mid + 8 + np.maximum(0, distance - 91) * 0.6
    seat = np.minimum(bottom, limit)
    # Sütun boşlukları (ör. kulak arası) komşudan doldurulur.
    for x in range(L, R + 1):
        if seat[x] < 0:
            seat[x] = seat[x - 1]
    # Dışa doğru yumuşak iniş.
    for x in range(L - 1, -1, -1):
        seat[x] = seat[L] + (L - x) * SLOPE
    for x in range(R + 1, N):
        seat[x] = seat[R] + (x - R) * SLOPE
    return seat - OVERLAP


def cut_mask(a, flaps):
    seat = seat_line(a, flaps)
    yy = np.arange(N)[:, None]
    m = (yy < seat[None, :]).astype(np.float32)
    # 1.5 px yumuşak kenar (şapkanın dışında kalan kısa kesik kenarları için).
    return Image.fromarray((m * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(1.2))


def save_alpha(im_l, path):
    rgba = Image.new('RGBA', (N, N), (255, 255, 255, 0))
    rgba.putalpha(im_l)
    rgba.save(AV / path, lossless=True)


def afro_temple_fill():
    """Ön bukleleri şakak içlerine kaydırıp kulakların arkasına yerleştir."""
    front_path = AV / 'hair/afro_front.webp'
    with Image.open(front_path) as art, Image.open(front_path.with_stem('afro_front_mask')) as mask:
        front = np.asarray(art.convert('RGBA'))
        dye = np.asarray(mask.convert('L'))

    def fade(values, start, end):
        t = np.clip((values - start) / (end - start), 0, 1)
        return t * t * (3 - 2 * t)

    rows, columns = np.ogrid[:N, :N]
    edge = np.minimum(columns, N - 1 - columns)
    # Alt bukleyi kulak çizgisine yaklaştır, üstteki birleşimi koru.
    inset = 22 + np.rint(8 * fade(rows, 205, 222) * fade(edge, 125, 154)).astype(int)
    shift = np.where(columns < N / 2, inset, -inset)
    source = ((rows - 3).clip(0, N - 1), (columns - shift).clip(0, N - 1))
    pixels = front[source].copy()

    # Üstte ve yanlarda dolguyu şakakla sınırla. Alt ucu kaynak buklenin
    # mürekkepli kenarı bitirsin; dikey solma açık zemini saçın içinden gösterir.
    coverage = fade(edge, 109, 129) * (1 - fade(edge, 179, 194))
    coverage = coverage * fade(rows, 158, 178)
    pixels[..., 3] = np.rint(pixels[..., 3] * coverage).astype(np.uint8)
    pixels[pixels[..., 3] == 0] = 0
    weights = np.where(pixels[..., 3] > 8, dye[source], 0)

    layer_path = 'hair/afro_fill_fit.webp'
    mask_path = 'hair/afro_fill_fit_mask.webp'
    Image.fromarray(pixels).save(AV / layer_path, lossless=True)
    Image.fromarray(weights).save(AV / mask_path, lossless=True)
    lum = pixels[..., :3] @ np.array([0.2126, 0.7152, 0.0722])
    ref = round(float(np.average(lum, weights=weights)), 4)
    return layer_path, mask_path, ref


def draw_straw_brim():
    """Kaynak kubbe ve kurdelenin arkasına tek parça dokulu siperlik çiz."""
    source = Path(__file__).with_name('kaynak') / 'straw.webp'
    with Image.open(source) as original:
        crown = np.array(original.convert('RGBA'))

    # Ön kenar ortada kaş hizasının üstünde, uçlarda başın iki yanına doğru yükselir.
    outline = (
        ((96, 164), (96, 154), (171, 132), (255, 132)),
        ((255, 132), (339, 132), (415, 154), (415, 164)),
        ((415, 164), (415, 172), (340, 178), (255, 178)),
        ((255, 178), (170, 178), (96, 172), (96, 164)),
    )
    scale = 4
    points = []
    for start, c1, c2, end in outline:
        for t in np.linspace(0, 1, 64):
            u = 1 - t
            points.append(tuple(scale * (u**3 * a + 3 * u*u*t * b + 3 * u*t*t * c + t**3 * d)
                                for a, b, c, d in zip(start, c1, c2, end)))
    coverage = Image.new('L', (N * scale, N * scale))
    ImageDraw.Draw(coverage).polygon(points, fill=255)
    inset = coverage.filter(ImageFilter.MinFilter(11))
    opacity = np.asarray(coverage.resize((N, N), Image.Resampling.LANCZOS))
    inside = np.asarray(inset.resize((N, N), Image.Resampling.LANCZOS)) / 255

    yy, xx = np.ogrid[:N, :N]
    spread = np.abs(xx - 255) / 159
    # Dokuma çizgileri ve ön kenardaki koyu kat, siperliğin kavisine paralel.
    row = yy - 8 * spread**2
    highlight = np.exp(-((row - 153) / 9)**2)
    shaded_lip = np.clip((row - 166) / 11, 0, 1)
    weave = 6 * np.sin(1.7 * row + .4 * np.sin(xx * .24)) + 3 * np.cos(1.1 * xx + np.pi * row)
    light = np.array([226, 151, 64]) + highlight[..., None] * [24, 37, 40]
    light -= shaded_lip[..., None] * [52, 62, 35]
    straw = np.clip(light + weave[..., None], 0, 255)
    brim = np.empty((N, N, 4), dtype=np.uint8)
    brim[..., :3] = np.rint(np.array([92, 48, 17]) * (1 - inside[..., None]) + straw * inside[..., None])
    brim[..., 3] = opacity

    # Renk maskesi kurdeleye ait. Az genişletmek, fiyonkun eski mürekkep dış çizgisini de korur.
    with Image.open(AV / 'hat/straw_mask.webp') as ribbon:
        ribbon_alpha = ribbon.convert('L').point(lambda v: 255 if v > 64 else 0).filter(ImageFilter.MaxFilter(5))
    keep = (yy <= 140 + 5 * np.minimum(spread**2, .32)) | (np.asarray(ribbon_alpha) > 0)
    crown[..., 3] = np.where(keep, crown[..., 3], 0)
    drawing = Image.alpha_composite(Image.fromarray(brim), Image.fromarray(crown))
    drawing.save(AV / 'hat/straw.webp', lossless=True)


def hat_fits(specs):
    hats = {}
    cuts = {}
    for name, spec in specs.items():
        layer = f'hat/{name}.webp'
        a = alpha(layer)
        fit = {'kind': spec['kind'], 'top': profile(a)}
        if spec.get('place'):
            fit['place'] = spec['place']
        if 'scarf_dy' in spec:
            # The crown sits higher over the scarf while its fabric stays intact.
            fit['hairDy'] = {'hair_headscarf': spec['scarf_dy']}
        if spec.get('perch'):
            # The cone is aligned to the head at the center of its base.
            x = int(np.median(np.where(a > 0.5)[1]))
            base = int(np.where(a[:, x] > 0.5)[0][-1])
            fit['perch'] = {'x': x, 'y': base}
        if spec['kind'] != 'top':
            im = cut_mask(a, spec.get('flaps', False))
            save_alpha(im, f'hat/{name}_cut.webp')
            fit['cut'] = f'hat/{name}_cut.webp'
            cuts[fit['cut']] = im
        hats[layer] = fit
    return hats, cuts


def sapka2_fits(man, names=SAPKA2):
    slots = man['slots']
    layers = {it['layer'] for it in slots['hat']['items']}
    if 'straw' in names and 'hat/straw.webp' in layers:
        draw_straw_brim()
    hats, cuts = hat_fits({name: SAPKA2[name] for name in names if f'hat/{name}.webp' in layers})
    front = {}
    for hair in slots['hair']['items']:
        front[hair['id']] = alpha(hair['layers']['front'])
    for fit in hats.values():
        if 'cut' in fit:
            fit['tuckedTop'] = {
                hair['id']: visible_top(front[hair['id']], cuts[fit['cut']], fit.get('place', {}))
                for hair in slots['hair']['items'] if hair['fit'][fit['kind']] == 'tuck'
            }
        if 'perch' in fit:
            perch = fit.pop('perch')
            x, y = perch['x'], perch['y']
            fit['hairDy'] = {}
            for hair_id, a in front.items():
                area = a[:, x - 8:x + 9] > 0.5
                cols = area[:, area.any(axis=0)]
                if cols.shape[1]:
                    contact = int(np.median(np.argmax(cols, axis=0)))
                    fit['hairDy'][hair_id] = max(0, contact + 9 - y)
    for it in slots['hat']['items']:
        if it['layer'] in hats:
            it['fit'] = hats[it['layer']]
    # Bant ve külahın saça oturuşu (yerleşim + saç başına kaydırma).
    if 'bow_band' in names or 'party' in names:
        sapka_otur.apply(man)
    return hats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--sac2', action='store_true', help='Yalnız ikinci saç partisinin oturuşunu ölç')
    group.add_argument('--sapka2', action='store_true', help='Yalnız ikinci şapka partisinin oturuşunu ölç')
    group.add_argument('--sapka', choices=SAPKA2, nargs='+', help='Yalnız seçilen ikinci parti şapkalarını yenile')
    args = parser.parse_args()
    man = json.loads((AV / 'manifest.json').read_text())
    if args.sapka2 or args.sapka:
        hats = sapka2_fits(man, args.sapka or SAPKA2)
    elif args.sac2:
        hats = {it['layer']: it['fit'] for it in man['slots']['hat']['items']}
        cuts = {}
        for fit in hats.values():
            if 'cut' in fit and 'tuckedTop' not in fit:
                with Image.open(AV / fit['cut']) as im:
                    cuts[fit['cut']] = im.getchannel('A')
    else:
        hats, cuts = hat_fits(SAPKA)
        for it in man['slots']['hat']['items']:
            if it['layer'] in hats:
                it['fit'] = hats[it['layer']]
    for it in [] if args.sapka2 or args.sapka else man['slots']['hair']['items']:
        name = it['id'][len('hair_'):]
        spec = SAC[name]
        if args.sac2 and not spec.get('under_hat'):
            continue
        front = alpha(it['layers']['front'])
        fit = {'brim': spec['brim'], 'wrap': spec['wrap'], 'top': profile(front)}
        tucked_front = front
        if spec.get('under_hat'):
            fit['useUnderHat'] = True
            tucked_front = alpha(it['layers']['frontUnderHat'])
        if 'min_squash' in spec:
            fit['minSquash'] = spec['min_squash']
        tucked = {
            hat['cut']: visible_top(tucked_front, cuts[hat['cut']], hat.get('place', {}))
            for hat in hats.values() if hat.get('cut') in cuts and spec.get(hat['kind']) == 'tuck'
        }
        if tucked:
            fit['tuckedTop'] = tucked
        if name == 'afro':
            src, mask, ref = afro_temple_fill()
            for k in ('fill', 'fillUnderHat'):
                it['layers'][k] = src
                it['mask'][k] = mask
                it['ref'][k] = ref
        it['fit'] = fit
    if not (args.sapka2 or args.sapka):
        hats.update(sapka2_fits(man))
    (AV / 'manifest.json').write_text(sapka_otur.dump(man))
    print('şapka:', ', '.join(f"{k.split('/')[1][:-5]}={v['kind']}" for k, v in hats.items()))


if __name__ == '__main__':
    main()

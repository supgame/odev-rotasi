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
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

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
    'flower_crown': dict(kind='top'),
    'party': dict(kind='top', perch=True),
    'chef': dict(kind='wrap'),
    'fire': dict(kind='brim'),
    'grad': dict(kind='wrap', flaps=True, scarf_dy=-4),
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
# fill_reach: üst dolgunun ön saçın alt hattından ne kadar aşağı uzayabileceği.
# min_squash: şapkanın iki yanında görünmesi gereken topuzların en küçük dikey ölçeği.
SAC = {
    'short': dict(brim='tuck', wrap='tuck'),
    'ponytail': dict(brim='tuck', wrap='tuck'),
    'curly': dict(brim='tuck', wrap='tuck'),
    'afro': dict(brim='puff', wrap='puff', fill_reach=0),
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
FILL_CURVE = 60  # dolgu alt kavisinin genişliği (büyüdükçe daha yayvan)
CURL_INSET = 26  # özgün yan kıvrımı kulağa doğru içeri al
CURL_DROP = 24   # kıvrımı ön saçın biraz altına indir
CURL_BLEND_START, CURL_BLEND_END = 218, 238
CURL_TIP_RADIUS = 4  # alttaki kıvrımın sivri ucunu yuvarlat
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
    dx = (1 - scale) * N / 2 + place.get('dx', 0)
    dy = (1 - scale) * N / 2 + place.get('dy', 0)
    moved = cut.transform(
        (N, N), Image.Transform.AFFINE, (1 / scale, 0, -dx / scale, 0, 1 / scale, -dy / scale),
        resample=Image.Resampling.BILINEAR,
    )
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


def fill_fit(hair, reach):
    """Yanağın boşluğunu, ön saçın yakındaki dokusuyla doldur."""
    front_rgba = np.asarray(Image.open(AV / f'hair/{hair}_front.webp').convert('RGBA'))
    front_mask = np.asarray(Image.open(AV / f'hair/{hair}_front_mask.webp').convert('RGB'))
    front = front_rgba[..., 3] > 127
    bottom = np.array([np.where(front[:, x])[0][-1] if front[:, x].any() else -1 for x in range(N)])
    # Üst dolgu, ön saçla yüz arasında boşluk kalmaması için yanlara doğru genişler.
    d = np.arange(-48, 49)
    bottom = ndimage.grey_dilation(bottom.astype(float), structure=-(d ** 2) / FILL_CURVE)
    yy = np.arange(N)[:, None]
    near = yy <= bottom[None, :] + reach
    keep = np.asarray(Image.fromarray((near * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
    y = np.maximum(0, yy - CURL_DROP)
    x = np.arange(N)
    x = np.clip(x + np.where(x < N / 2, -CURL_INSET, CURL_INSET), 0, N - 1)
    # Alt kenarda dolgunun düz biten alfasından özgün kıvrımın alfasına geç.
    fill_alpha = alpha(f'hair/{hair}_fill.webp')
    tip_grid = np.arange(-CURL_TIP_RADIUS, CURL_TIP_RADIUS + 1)
    tip_disk = tip_grid[:, None] ** 2 + tip_grid[None, :] ** 2 <= CURL_TIP_RADIUS ** 2
    curl = ndimage.grey_opening(front_rgba[y, x, 3], footprint=tip_disk)
    curl_alpha = curl / 255 * fill_alpha.max(axis=0)
    blend = np.clip((yy - CURL_BLEND_START) / (CURL_BLEND_END - CURL_BLEND_START), 0, 1)
    blend = blend ** 2 * (3 - 2 * blend)
    fitted_alpha = fill_alpha * keep * (1 - blend) + curl_alpha * blend
    # Üst dolguda kaynak kıvrımın dışına taşan renk ve boya maskesini en yakın opak pikselden al.
    sample_y, sample_x = ndimage.distance_transform_edt(
        front_rgba[..., 3] < 240, return_distances=False, return_indices=True,
    )
    source = (sample_y[y, x], sample_x[y, x])
    rgba = front_rgba[source].copy()
    rgba[..., 3] = (fitted_alpha * 255).round().astype(np.uint8)
    rgba[rgba[..., 3] == 0] = 0
    Image.fromarray(rgba, 'RGBA').save(AV / f'hair/{hair}_fill_fit.webp', lossless=True)
    mask = np.where(rgba[..., 3, None] > 0, front_mask[source], 0)
    Image.fromarray(mask, 'RGB').save(AV / f'hair/{hair}_fill_fit_mask.webp', lossless=True)
    return f'hair/{hair}_fill_fit.webp', f'hair/{hair}_fill_fit_mask.webp'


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


def sapka2_fits(man):
    slots = man['slots']
    layers = {it['layer'] for it in slots['hat']['items']}
    hats, cuts = hat_fits({name: spec for name, spec in SAPKA2.items() if f'hat/{name}.webp' in layers})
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
    return hats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--sac2', action='store_true', help='Yalnız ikinci saç partisinin oturuşunu ölç')
    group.add_argument('--sapka2', action='store_true', help='Yalnız ikinci şapka partisinin oturuşunu ölç')
    args = parser.parse_args()
    man = json.loads((AV / 'manifest.json').read_text())
    if args.sapka2:
        hats = sapka2_fits(man)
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
    for it in [] if args.sapka2 else man['slots']['hair']['items']:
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
        if spec.get('fill_reach') is not None:
            src, mask = fill_fit(name, spec['fill_reach'])
            for k in ('fill', 'fillUnderHat'):
                it['layers'][k] = src
                it['mask'][k] = mask
                it['ref'][k] = it['ref']['front']
        it['fit'] = fit
    if not args.sapka2:
        hats.update(sapka2_fits(man))
    text = json.dumps(man, ensure_ascii=False, indent=2)
    # Tepe profilleri tek satırda kalsın.
    text = re.sub(r'"top": \[\s+([\d,\s]+?)\s+\]', lambda m: '"top": [' + re.sub(r'\s+', ' ', m.group(1)) + ']', text)
    (AV / 'manifest.json').write_text(text + '\n')
    print('şapka:', ', '.join(f"{k.split('/')[1][:-5]}={v['kind']}" for k, v in hats.items()))


if __name__ == '__main__':
    main()

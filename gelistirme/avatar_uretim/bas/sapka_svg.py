"""Sihirbaz silindiri ve dinozor şapkasını SVG'den çizer; webp, _cut maskesi ve manifest alanlarını aynı ölçüde (512x512) yeniler.

Kaynak SVG'ler public/av/hat/{tophat,dino}.svg. Kurbağa, pervaneli ve aşçı şapkasının görseline dokunmaz,
yalnız aynı kurallarla fit verisini (top profili, _cut, saç başına tuckedTop) yeniden ölçer.
Yazdığı yerler: public/av/hat/{tophat,dino,frog,propeller,chef}*, manifest.json içindeki bu şapkalar
ve saçların bu şapkalara ait tuckedTop alanı.

Gerekenler: numpy + Pillow (python), @napi-rs/canvas (node; --canvas ile modül klasörü).
Çalıştır: python3 gelistirme/avatar_uretim/bas/sapka_svg.py [--canvas /tmp/odev-uyum/node_modules] [--yalniz-fit]
"""
import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import sapka_otur
import uret

AV = uret.AV
HAT = AV / 'hat'
INK = '#2a1d2e'


def quad(p0, p1, p2, t):
    return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * p1 + t * t * p2


def star(cx, cy, r, inner=0.45, rot=-90):
    pts = []
    for i in range(10):
        a = math.radians(rot + i * 36)
        rr = r if i % 2 == 0 else r * inner
        pts.append(f'{cx + rr * math.cos(a):.1f} {cy + rr * math.sin(a):.1f}')
    return 'M' + 'L'.join(pts) + 'Z'


def tophat_svg():
    """Altı genişleyen saten silindir + oval tabla. Kenarda boynuz gibi uç yok; tabla düz bir elips."""
    crown = 'M192 30Q187 100 158 146Q256 172 354 146Q325 100 320 30Z'
    stars = ''.join(
        f'<path d="{star(x, y, r)}" fill="#ffd54a" stroke="#5a3a12" stroke-width="{w}" stroke-linejoin="round"/>'
        for x, y, r, w in ((292, 129, 11, 1.8), (214, 129, 5.5, 1.2), (346, 126, 5.5, 1.2)))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs>
<clipPath id="c"><path d="{crown}"/></clipPath>
<linearGradient id="silk" x2="1"><stop stop-color="#15111d"/><stop offset=".2" stop-color="#2b2440"/><stop offset=".34" stop-color="#554878"/><stop offset=".5" stop-color="#2a2238"/><stop offset=".82" stop-color="#171220"/><stop offset="1" stop-color="#0c0910"/></linearGradient>
<linearGradient id="shade" y2="1"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
<linearGradient id="brim" y2="1"><stop stop-color="#3d3552"/><stop offset="1" stop-color="#1a1424"/></linearGradient>
<radialGradient id="top" cx=".4" cy=".35" r=".8"><stop stop-color="#5a4d78"/><stop offset="1" stop-color="#2a2238"/></radialGradient>
<linearGradient id="rib" x2="1"><stop stop-color="#8a4fd0"/><stop offset=".4" stop-color="#b47cf0"/><stop offset=".75" stop-color="#7a40bd"/><stop offset="1" stop-color="#4f2388"/></linearGradient></defs>
<g stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"><ellipse cx="256" cy="152" rx="128" ry="18" fill="#120d19"/><ellipse cx="256" cy="146" rx="128" ry="18" fill="url(#brim)"/></g>
<path d="M146 144Q256 122 366 144" fill="none" stroke="#7d71a0" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>
<path d="{crown}" fill="url(#silk)" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>
<path d="{crown}" fill="url(#shade)"/>
<g clip-path="url(#c)"><path d="M140 104Q256 122 372 104V138Q256 156 140 138Z" fill="url(#rib)"/>
<path d="M140 104Q256 122 372 104M140 138Q256 156 372 138" fill="none" stroke="#f3c94a" stroke-width="1.8"/>
<path d="M140 104Q256 122 372 104" fill="none" stroke="#e6d0ff" stroke-opacity=".7" stroke-width="1.2" transform="translate(0 2.5)"/></g>
{stars}
<ellipse cx="256" cy="30" rx="64" ry="10" fill="url(#top)" stroke="{INK}" stroke-width="3.5"/>
<path d="M211 44Q207 76 205 106" fill="none" stroke="#fff" stroke-opacity=".26" stroke-width="7" stroke-linecap="round"/>
<path d="M226 46Q224 66 223 82" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="3" stroke-linecap="round"/>
<path d="M300 44Q304 80 308 104" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="6" stroke-linecap="round"/>
<path d="M196 28Q256 20 316 28" fill="none" stroke="#c9b8ee" stroke-opacity=".5" stroke-width="1.8" stroke-linecap="round"/>
<g fill="#ffe680"><path d="M382 66l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z"/><path d="M134 72l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g></svg>
'''


def dino_svg():
    """Başı şakaklarda kavrayan dinozor şapkası: küçük dişler, yakın ve ileri bakan gözler, dikişli kumaş."""
    # Çene çizgisi: (146,157) -> (366,157), kontrol (256,127): orta 142
    teeth = ''
    n = 15
    for i in range(n):
        t = (i + 0.5) / n
        x = quad(146, 256, 366, t)
        y = quad(157, 127, 157, t)
        teeth += f'<path d="M{x - 5.2:.1f} {y - 0.6:.1f}L{x:.1f} {y + 8:.1f}L{x + 5.2:.1f} {y - 0.6:.1f}z"/>'
    dome = ('M149 186C135 160 138 120 168 96C194 76 230 66 256 66C282 66 318 76 344 96C374 120 377 160 363 186'
            'C350 173 330 166 300 165C280 164.500 232 164.500 212 165C182 166 162 173 149 186Z')
    spikes = ''.join(
        f'<path transform="rotate({r} {cx} {cy})" d="M{cx - h} {cy + 8}Q{cx - h / 2} {cy - 14} {cx} {cy - 26 - k}Q{cx + h / 2} {cy - 14} {cx + h} {cy + 8}Z"/>'
        for r, cx, cy, h, k in ((-30, 188, 94, 14, 0), (-15, 221, 76, 16, 8), (0, 256, 68, 18, 14), (15, 291, 76, 16, 8), (30, 324, 94, 14, 0)))
    spots = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 0.8:.1f}"/>' for x, y, r in (
        (178, 124, 8), (206, 100, 5.5), (306, 98, 6.5), (336, 124, 9), (258, 84, 4.5), (160, 152, 5.5), (352, 150, 5.5), (234, 126, 3.5), (284, 124, 4)))
    eye = lambda x: (
        f'<path d="M{x - 14} 111Q{x} 90 {x + 14} 111" fill="#4fae52" stroke="#3a2318" stroke-width="2.4" stroke-linecap="round"/>'
        f'<ellipse cx="{x}" cy="112" rx="11" ry="12" fill="#fff" stroke="#3a2318" stroke-width="2.4"/>'
        f'<circle cx="{x}" cy="113.500" r="6" fill="#2a1a14"/><circle cx="{x + 2}" cy="111" r="2" fill="#fff"/>'
        f'<path d="M{x - 11} 104Q{x} 97 {x + 11} 104" fill="none" stroke="#3a2318" stroke-width="2.2" stroke-linecap="round"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs>
<radialGradient id="lit" cx=".38" cy=".22" r=".7"><stop stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="dark" cx=".45" cy=".25" r=".85"><stop offset=".55" stop-color="#2a1420" stop-opacity="0"/><stop offset="1" stop-color="#2a1420" stop-opacity=".4"/></radialGradient>
<clipPath id="s"><path d="{dome}"/></clipPath>
<linearGradient id="g" y2="1"><stop stop-color="#86d36a"/><stop offset="1" stop-color="#3f9a4a"/></linearGradient>
<linearGradient id="sp" y2="1"><stop stop-color="#ffb35c"/><stop offset="1" stop-color="#e7672e"/></linearGradient></defs>
<g fill="url(#sp)" stroke="#3a2318" stroke-width="2.6" stroke-linejoin="round">{spikes}</g>
<path d="{dome}" fill="url(#g)"/>
<g clip-path="url(#s)"><g fill="#2f7d3c" fill-opacity=".5">{spots}</g>
<g fill="none" stroke="#2a6a34" stroke-opacity=".5" stroke-width="2.2" stroke-linecap="round"><path d="M176 136Q184 128 192 136M196 142Q204 134 212 142M300 142Q308 134 316 142M320 136Q328 128 336 136M236 92Q244 86 252 92M262 92Q270 86 278 92"/></g>
<g fill="none" stroke="#e9f7b8" stroke-opacity=".75" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round"><path d="M256 70Q252 100 256 136"/><path d="M186 92Q168 110 160 140"/><path d="M326 92Q344 110 352 140"/></g>
<path d="M108 157Q256 127 404 157V240H108Z" fill="#d9ec8c"/>
<path d="M108 168Q256 138 404 168" fill="none" stroke="#a9c75a" stroke-opacity=".7" stroke-width="2" stroke-dasharray="6 5"/>
<g fill="#fffdf2" stroke="#3a2318" stroke-width="1.4" stroke-linejoin="round">{teeth}</g>
<path d="M146 157Q256 127 366 157" fill="none" stroke="#3a2318" stroke-width="2.4"/></g>
<g clip-path="url(#s)"><rect x="120" y="60" width="280" height="140" fill="url(#lit)"/><rect x="120" y="60" width="280" height="140" fill="url(#dark)"/></g>
{eye(228)}{eye(284)}
<path d="M168 126Q180 104 208 90" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>
<path d="{dome}" fill="none" stroke="#3a2318" stroke-width="3" stroke-linejoin="round"/></svg>
'''


SVG = {'tophat': tophat_svg, 'dino': dino_svg}
# Yerleşim ve sınıf manifest'teki mevcut değerden okunur; burada yalnız hangi şapkaların işleneceği.
SHAPKALAR = ('tophat', 'dino', 'frog', 'propeller')
TUCK_HAIR = {'propeller': ('hair_afro',)}


def render(canvas, names):
    with tempfile.TemporaryDirectory() as tmp:
        files = []
        for n in names:
            p = Path(tmp) / f'{n}.svg'
            p.write_text(SVG[n]())
            (HAT / f'{n}.svg').write_text(SVG[n]())
            files.append(str(HAT / f'{n}.svg'))
        subprocess.run(['node', str(Path(__file__).with_name('svg_ciz.mjs')), canvas, tmp, *files], check=True)
        for n in names:
            im = Image.open(Path(tmp) / f'{n}.png').convert('RGBA')
            assert im.size == (512, 512)
            im.save(HAT / f'{n}.webp', lossless=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--canvas', default='/tmp/odev-uyum/node_modules', help='@napi-rs/canvas içeren node_modules')
    ap.add_argument('--yalniz-fit', action='store_true', help='SVG çizme, yalnız fit/cut/tuckedTop yenile')
    ap.add_argument('--sapka', choices=SHAPKALAR, help='Yalnız seçilen şapkanın verisini yenile')
    args = ap.parse_args()
    names = (args.sapka,) if args.sapka else SHAPKALAR
    drawings = [name for name in names if name in SVG]
    if drawings and not args.yalniz_fit:
        render(args.canvas, drawings)
    man = json.loads((AV / 'manifest.json').read_text())
    items = {it['id']: it for it in man['slots']['hat']['items']}
    cuts = {}
    for n in names:
        it = items['hat_' + n]
        fit = it['fit']
        a = uret.alpha(f'hat/{n}.webp')
        fit['top'] = uret.profile(a)
        if n in TUCK_HAIR:
            fit['tuckHair'] = list(TUCK_HAIR[n])
        im = uret.cut_mask(a, False)
        uret.save_alpha(im, f'hat/{n}_cut.webp')
        fit['cut'] = f'hat/{n}_cut.webp'
        cuts[fit['cut']] = (im, fit)
    for hair in man['slots']['hair']['items']:
        spec = uret.SAC[hair['id'][len('hair_'):]]
        for cut, (im, fit) in cuts.items():
            tailored = hair['id'] in fit.get('tuckHair', ())
            if tailored or spec.get(fit['kind']) == 'tuck':
                key = 'frontUnderHat' if tailored or spec.get('under_hat') else 'front'
                front = uret.alpha(hair['layers'][key])
                hair['fit'].setdefault('tuckedTop', {})[cut] = uret.visible_top(front, im, fit.get('place', {}))
    (AV / 'manifest.json').write_text(sapka_otur.dump(man))
    print('tamam:', ', '.join(names))


if __name__ == '__main__':
    main()

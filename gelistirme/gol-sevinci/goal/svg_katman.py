#!/usr/bin/python3
"""Forma SVG katmanlarını PNG'ye basar (sistem python3: gi/Rsvg/Pango gerekir).

formalar/uret.py'deki 8 forma tanımını (F), desenleri, armaları, marka ve yazı
fonksiyonlarını AYNEN kullanır; uret.py'nin çıktı üreten kısmı çalıştırılmaz.

Kullanım:  /usr/bin/python3 svg_katman.py is.json
is.json = {"meta": "yol.json" (opsiyonel, F özetini yazar),
           "isler": [ {tur, id, out, ...}, ... ]}
tur = "desen": {tr:[s,tx,ty]}  -> out_govde.png, out_ks.png, out_kg.png (512 tam kaplama)
tur = "baski": {marka:[x,y,k,aci], arma:[x,y,k,aci], ad:[x,y,boy,maxw,aci], no:[x,y,boy,maxw,aci]}
             -> out.png (şeffaf; yalnız marka+arma+isim+numara)
tur = "kart": bağımsız forma SVG'si (uret.py svg() ile)
"""
import json, sys
from pathlib import Path
import gi
gi.require_version('Rsvg', '2.0'); gi.require_version('Pango', '1.0'); gi.require_version('PangoCairo', '1.0')
from gi.repository import Rsvg
import cairo

HERE = Path(__file__).resolve().parent
URET = HERE.parent / "formalar" / "uret.py"
kaynak = URET.read_text(encoding="utf-8").split("# ---------- çıktılar ----------")[0]
NS = {"__file__": str(URET), "__name__": "uret_kutuphane"}
exec(compile(kaynak, str(URET), "exec"), NS)
F = {f["id"]: f for f in NS["F"]}
yazi, nike, adidas, arma, svg = (NS[k] for k in ("yazi", "nike", "adidas", "arma", "svg"))
W = H = 512


def bas(svg_ic, out):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{svg_ic}</svg>'
    h = Rsvg.Handle.new_from_data(s.encode())
    sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    vp = Rsvg.Rectangle(); vp.x = 0; vp.y = 0; vp.width = W; vp.height = H
    h.render_document(cairo.Context(sf), vp)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    sf.write_to_png(str(out))


def desen(f, tr, out):
    s, tx, ty = tr
    govde, ks, kg = f["des"]()
    g = lambda d: f'<g transform="translate({tx:.2f} {ty:.2f}) scale({s:.4f})">{d}</g>'.replace("ID-", f["id"] + "-")
    o = Path(out)
    bas(g(govde), o.with_name(o.stem + "_govde.png"))
    bas(g(ks), o.with_name(o.stem + "_ks.png"))
    bas(g(kg), o.with_name(o.stem + "_kg.png"))


def grup(x, y, k, aci, ic):
    return f'<g transform="translate({x:.1f} {y:.1f}) rotate({aci:.1f}) scale({k:.4f})">{ic}</g>'


def baski(f, j, out):
    o = ""
    if j.get("marka"):
        x, y, k, a = j["marka"]
        o += grup(x, y, k, a, nike(0, 0, f["mc"], .95) if f["marka"] == "nike" else adidas(0, 0, f["mc"]))
    if j.get("arma"):
        x, y, k, a = j["arma"]
        o += grup(x, y, k, a, arma(f["arma"]))
    # yazılar 54/210 px ölçeğinde çizilip küçültülür: kontur oranı formalar/uret.py ile aynı kalır
    if j.get("ad"):
        x, y, boy, maxw, a = j["ad"]; k = boy / 54
        if f["id"] == "ronaldo": t = yazi(f["ad"], 0, 0, 54, f["yf"], maxw=maxw / k, ara=2)
        else: t = yazi(f["ad"], 0, 0, 54, f["yf"], maxw=maxw / k, ara=1, stroke=f["yk"], sw=8)
        o += grup(x, y, k, a, t)
    if j.get("no"):
        x, y, boy, maxw, a = j["no"]; k = boy / 210
        t = yazi(str(f["no"]), 0, 0, 210, f["yf"], maxw=maxw / k, stroke=f["yk"], sw=14,
                 dis="#000" if f["id"] in ("yildiz",) else None, dsw=18)
        o += grup(x, y, k, a, t)
    bas(o.replace("ID-", f["id"] + "-b-"), out)


def main():
    is_ = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if is_.get("meta"):
        keys = ("id", "ad", "no", "kulup", "marka", "mc", "yaka", "man", "yf", "yk", "omuz")
        Path(is_["meta"]).write_text(json.dumps({i: {k: f.get(k) for k in keys} for i, f in F.items()},
                                                ensure_ascii=False, indent=1), encoding="utf-8")
    for j in is_.get("isler", []):
        f = F[j["id"]]
        if j["tur"] == "desen": desen(f, j["tr"], j["out"])
        elif j["tur"] == "baski": baski(f, j, j["out"])
        elif j["tur"] == "kart": Path(j["out"]).write_text(svg(f, ' width="600" height="630"'), encoding="utf-8")
        else: raise SystemExit("bilinmeyen tür " + j["tur"])


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""8 forma: bağımsız SVG + offline index.html + 4x2 PNG pafta. Çalıştır: python3 uret.py
Yazılar yola (path) çevrilir, her cihazda aynı görünür."""
import math, re
from pathlib import Path
import gi
gi.require_version('Pango','1.0'); gi.require_version('PangoCairo','1.0'); gi.require_version('Rsvg','2.0')
from gi.repository import Pango, PangoCairo, Rsvg
import cairo

HERE=Path(__file__).resolve().parent; KOK=HERE.parent

# ---------- yazı -> path ----------
def yazi(s,x,y,boy,fill,stroke=None,sw=0,maxw=None,font="Noto Sans Condensed Black",ara=0,hiza="orta",dis=None,dsw=0):
    ctx=cairo.Context(cairo.ImageSurface(cairo.FORMAT_A8,1,1))
    lay=PangoCairo.create_layout(ctx)
    fd=Pango.FontDescription.from_string(font); fd.set_absolute_size(boy*Pango.SCALE)
    lay.set_font_description(fd); lay.set_text(s,-1)
    if ara:
        al=Pango.AttrList(); al.insert(Pango.attr_letter_spacing_new(int(ara*Pango.SCALE))); lay.set_attributes(al)
    PangoCairo.layout_path(ctx,lay)
    x1,y1,x2,y2=ctx.path_extents()
    taban=lay.get_baseline()/Pango.SCALE
    d=[]
    for t,p in ctx.copy_path():
        if t==cairo.PathDataType.CLOSE_PATH: d.append("Z"); continue
        k={cairo.PathDataType.MOVE_TO:"M",cairo.PathDataType.LINE_TO:"L",cairo.PathDataType.CURVE_TO:"C"}[t]
        d.append(k+" ".join(f"{v:.1f}" for v in p))
    w=x2-x1; sx=min(1,maxw/w) if maxw else 1
    ox={"orta":(x1+x2)/2,"sol":x1,"sag":x2}[hiza]
    tr=f'translate({x} {y}) scale({sx:.3f} 1) translate({-ox:.1f} {-taban:.1f})'
    d="".join(d); o=""
    if dis: o+=f'<path d="{d}" fill="none" stroke="{dis}" stroke-width="{dsw}" stroke-linejoin="round"/>'
    if stroke: o+=f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>'
    o+=f'<path d="{d}" fill="{fill}"/>'
    return f'<g transform="{tr}">{o}</g>'

# ---------- gövde geometrisi (600x660) ----------
GOVDE=("M236 62 C255 76 277 82 300 82 C323 82 345 76 364 62 L428 86 C440 92 449 100 456 112 "
       "C446 160 440 200 439 232 C436 330 438 420 450 602 C405 622 352 630 300 630 C248 630 195 622 150 602 "
       "C162 420 164 330 161 232 C160 200 154 160 144 112 C151 100 160 92 172 86 Z")
KOL_SOL="M172 86 C130 100 96 130 74 170 L28 288 C54 309 94 323 128 326 L163 242 C162 196 156 150 144 112 C152 100 161 92 172 86 Z"
KOL_SAG="M428 86 C470 100 504 130 526 170 L572 288 C546 309 506 323 472 326 L437 242 C438 196 444 150 456 112 C448 100 439 92 428 86 Z"

def r(x,y,w,h,f): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{f}"/>'
def p(d,f="none",s=None,sw=1,ex=""):
    return f'<path d="{d}" fill="{f}"'+(f' stroke="{s}" stroke-width="{sw}"' if s else "")+f' {ex}/>'

def nike(x,y,c,k=1.0):
    return f'<g transform="translate({x} {y}) scale({k})">'+p("M-27 0 C-33 9 -31 17 -21 17 C-15 17 -8 14 0 11 L34 -12 L-9 5 C-17 8 -23 7 -22 1 C-22 -2 -20 -5 -17 -9 C-22 -6 -25 -3 -27 0Z",c)+'</g>'
def adidas(x,y,c):
    return f'<g transform="translate({x} {y})">'+p("M-24 10 L-15 5 L-9 15 L-18 15Z M-12 -2 L-3 -7 L10 15 L1 15Z M0 -14 L9 -19 L29 15 L20 15Z",c)+'</g>'

def omuz_seritleri(c):
    o=""
    for i in (0,9,18):
        o+=p(f"M{232-i*1.5} {61+i*.55} L172 {86+i*.3} C132 {100+i} {98+i*.4} {130+i} {76+i*.2} {172+i*.6}",s=c,sw=5)
        o+=p(f"M{368+i*1.5} {61+i*.55} L428 {86+i*.3} C468 {100+i} {502-i*.4} {130+i} {524-i*.2} {172+i*.6}",s=c,sw=5)
    return o

# ---------- armalar (merkez 0,0 ; ~80px) ----------
def arma_gs():
    o=""
    for i,x in enumerate((-30,-10,10,30)):
        y=-47 if i in (1,2) else -41
        pts=" ".join(f"{x+math.sin(a*math.pi/5)*(8 if a%2==0 else 3.5):.1f},{y-math.cos(a*math.pi/5)*(8 if a%2==0 else 3.5):.1f}" for a in range(10))
        o+=f'<polygon points="{pts}" fill="#ffd23a" stroke="#7a0c24" stroke-width="1.2"/>'
    o+='<circle cy="3" r="37" fill="#fff" stroke="#7a0c24" stroke-width="2"/>'
    o=o.split('<circle cy="3"')[0]
    o+='<ellipse cy="5" rx="34" ry="40" fill="#fff" stroke="#7a0c24" stroke-width="2.5"/>'
    G="M15 -18 C7 -28 -12 -28 -20 -13 C-28 3 -20 23 -3 24 C8 25 16 19 17 8 L17 4 L3 4"
    S="M14 -9 C9 -16 -7 -15 -6 -5 C-5 3 13 1 13 11 C13 20 -3 21 -9 13"
    o+=p(G,s="#c4122f",sw=9)
    o+=p(S,s="#7a4a00",sw=10.5,ex='stroke-linecap="round"')+p(S,s="#fdb515",sw=8,ex='stroke-linecap="round"')
    o+=p("M17 14 L17 4 L3 4",s="#c4122f",sw=9)
    o+=yazi("1905",0,39,11,"#111",maxw=30)
    return o

def arma_juve():
    o=r(-30,-48,60,92,"#fff").replace("/>",' rx="7" stroke="#111" stroke-width="1.5"/>')
    o+=yazi("JUVENTUS",0,-33,13,"#111",maxw=50)
    o+=p("M-17 -27 L17 -27 L17 17 C17 31 8 39 -3 39 C-14 39 -21 31 -21 18 L-8 18 C-8 24 -7 28 -2 28 C3 28 4 24 4 17 L4 -16 L-17 -16 Z","#111")
    return o

def arma_barca():
    d="M-38 -32 C-27 -27 -20 -34 -13 -38 C-5 -33 5 -33 13 -38 C20 -34 27 -27 38 -32 C35 -23 32 -18 34 -12 C41 5 40 24 20 33 C10 37 4 39 0 44 C-4 39 -10 37 -20 33 C-40 24 -41 5 -34 -12 C-32 -18 -35 -23 -38 -32Z"
    cid="bc"
    o=f'<clipPath id="ID-{cid}"><path d="{d}"/></clipPath>'+p(d,"#f2c230")
    o+=f'<g clip-path="url(#ID-{cid})">'
    o+=r(-40,-40,40,32,"#fff")+r(-23,-40,8,32,"#c8102e")+r(-40,-25,40,8,"#c8102e")
    o+=r(0,-40,40,32,"#f8cf2c")+"".join(r(x,-40,4,32,"#c8102e") for x in (5,13,21,29))
    o+=r(-40,-9,80,15,"#f2c230")
    o+=r(-40,6,80,40,"#0b4ea2")+"".join(r(x,6,11.4,40,"#a50044") for x in (-28.5,-5.7,17.1))
    o+='</g>'+p("M-38 -8H38M-37 6H37",s="#111",sw=1.5)
    o+=yazi("FCB",0,4,14,"#111",ara=3)
    o+='<circle cy="23" r="10" fill="#e8a63a" stroke="#111" stroke-width="1.2"/>'+p("M0 17 L5 21 L3 27 H-3 L-5 21Z M0 17V13 M5 21L10 20 M3 27L6 32 M-3 27L-6 32 M-5 21L-10 20","none","#5b3306",1.3)
    o+=p(d,s="#0d2b5c",sw=5)+p(d,s="#f2c230",sw=1.8)
    return o

def arma_arsenal():
    A="#d8b45a"; K="#7a5a17"
    d="M-36 -36 C-16 -43 16 -43 36 -36 C40 -4 34 25 0 44 C-34 25 -40 -4 -36 -36Z"
    o=p(d,"#d20a17",A,5)
    o+=yazi("Arsenal",0,-17,19,"#fff",maxw=60)
    # altın savaş topu
    o+=p("M-25 3 C-27 -3 -22 -6 -17 -4 L24 0 L25 -3 L29 -2 L28 11 L24 11 L24 9 L1 13 L-19 11 C-25 11 -27 7 -25 3Z",A,K,1.2)
    o+=p("M-6 12 L17 25 L26 25 L26 29 L13 29 L-12 17Z",A,K,1)
    o+=f'<circle cx="-7" cy="17" r="11" fill="#d20a17" stroke="{A}" stroke-width="3.5"/>'
    for i in range(8):
        a=i*math.pi/4
        o+=p(f"M-7 17 L{-7+10*math.cos(a):.1f} {17+10*math.sin(a):.1f}",s=A,sw=2)
    o+=f'<circle cx="-7" cy="17" r="3.2" fill="{A}"/>'
    return o

def arma_rm():
    A="#e0b12f"; K="#80600f"
    o=""
    o+=p("M-25 -22 C-34 -38 -21 -44 -13 -35 C-13 -47 -3 -47 0 -41 C3 -47 13 -47 13 -35 C21 -44 34 -38 25 -22 Z",A,K,1.6)
    o+=p("M-22 -27 H22",s="#b4172f",sw=4)+p("M0 -41 V-51 M-4 -48 H4",s=K,sw=2.4)
    o+="".join(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#fff" stroke="{K}"/>' for x,y in ((-20,-37),(-7,-41),(7,-41),(20,-37)))
    o+='<clipPath id="ID-rm"><circle cy="9" r="33"/></clipPath><circle cy="9" r="33" fill="#fff"/>'
    o+=f'<g clip-path="url(#ID-rm)">'+p("M-34 -15 L-22 -28 L36 33 L23 45Z","#4b3593")+'</g>'
    mono=lambda t,x,y,s:yazi(t,x,y,s,A,stroke=K,sw=2.4,font="Noto Serif Bold")
    o+=mono("M",0,23,38)+mono("C",-13,27,42)+mono("F",13,29,35)
    o+=f'<circle cy="9" r="33" fill="none" stroke="{A}" stroke-width="5"/><circle cy="9" r="36" fill="none" stroke="{K}" stroke-width="1.2"/><circle cy="9" r="30" fill="none" stroke="{K}" stroke-width="1"/>'
    return o

def arma_psg():
    o='<circle r="41" fill="#061f4a" stroke="#fff" stroke-width="3"/><circle r="29" fill="none" stroke="#fff" stroke-width="1.3"/>'
    def halka(s,a0,a1,rad,ters=False):
        h=""
        for i,ch in enumerate(s):
            if ch==" ": continue
            a=a0+(a1-a0)*i/(len(s)-1)
            x=rad*math.sin(math.radians(a)); y=-rad*math.cos(math.radians(a))
            h+=f'<g transform="translate({x:.1f} {y:.1f}) rotate({a+180 if ters else a:.1f})">{yazi(ch,0,3.4,9.6,"#fff")}</g>'
        return h
    o+=halka("PARIS",-52,52,35)+halka("SAINT-GERMAIN",250,110,35,True)
    o+=p("M-2 -27 H2 L3 -12 L6 -2 L11 9 L19 20 H9 C7 11 3 8 0 8 C-3 8 -7 11 -9 20 H-19 L-11 9 L-6 -2 L-3 -12Z","#da1a32")
    o+=p("M-6 -2 H6 M-10 8 H10 M-4 -11 H4",s="#fff",sw=1.5)
    o+=p("M0 9 C5 14 4 19 1 22 C4 23 5 18 10 18 C14 19 12 25 8 24 C9 21 4 22 3 25 L6 29 H2 L0 27 L-2 29 H-6 L-3 25 C-4 22 -9 21 -8 24 C-12 25 -14 19 -10 18 C-5 18 -4 23 -1 22 C-4 19 -5 14 0 9Z","#fff")
    return o

# ---------- desenler ----------
def serit(renkler,xs,w): return "".join(r(x,0,w,660,renkler) for x in xs)

def d_gs():
    b=r(0,0,300,660,"#fdb515")+r(300,0,300,660,"#a9062f")
    return b, r(0,0,300,660,"#fdb515"), r(300,0,300,660,"#a9062f")
def d_juve():
    b=r(0,0,600,660,"#f4f3ef")
    for x,w in ((161,36),(232,45),(323,45),(403,36)):
        b+=r(x,0,w,660,"#111216")
        for y in range(40,660,7):
            b+=p(f"M{x-6} {y+5}L{x+1} {y} M{x+w-1} {y+5}L{x+w+6} {y}",s="#111216",sw=1.8)
    return b, r(0,0,600,660,"#f4f3ef"), r(0,0,600,660,"#f4f3ef")
def d_barca24():
    M,B="#a20a46","#064a96"
    b=r(0,0,300,660,B)+r(300,0,300,660,M)
    return b, r(0,0,600,660,M), r(0,0,600,660,B)
def d_ars():
    b=r(0,0,600,660,"#e20613")
    w=r(0,0,600,660,"#f8f6f1")
    return b,w,w
def d_barca11():
    M,B="#9c0c43","#08509e"
    b=r(0,0,600,660,B)+serit(M,(176,238,300,362,424),31)+serit(M,(114,),31)
    b+="".join(r(x,0,2,660,"#d7a84b").replace('/>',' opacity=".25"/>') for x in range(176,450,31))
    return b, r(0,0,600,660,B)+serit(M,(96,142),23), r(0,0,600,660,B)+serit(M,(435,481),23)
def d_rm():
    b=r(0,0,600,660,"#fbfaf7")
    b+=p("M161 232 C164 330 162 420 150 602 L166 608 C176 440 178 330 161 232Z M439 232 C436 330 438 420 450 602 L434 608 C424 440 422 330 439 232Z","#59418f")
    w=r(0,0,600,660,"#fbfaf7"); return b,w,w
def d_barca14():
    M,B="#a80b45","#0050a0"
    b=r(0,0,600,660,B)+serit(M,(172,274,376),50)
    return b, r(0,0,600,660,M), r(0,0,600,660,B)
def d_psg():
    N="#07204a"; b=r(0,0,600,660,N)
    b+=r(244,0,112,660,"#f4f4f4")+r(253,0,94,660,"#d5152f")
    return b, r(0,0,600,660,N), r(0,0,600,660,N)

F=[
 dict(id="icardi",ad="ICARDI",no=9,kulup="Galatasaray",sezon="23/24",fiyat=35,des=d_gs,arma=arma_gs,marka="nike",mc="#fff",
      yaka=("#a9062f","#fdb515","yuvarlak"),man=("#a9062f","#fdb515"),yf="#fff",yk="#4a0014"),
 dict(id="yildiz",ad="YILDIZ",no=10,kulup="Juventus",sezon="24/25",fiyat=35,des=d_juve,arma=arma_juve,marka="adidas",mc="#111216",omuz="#111216",
      yaka=("#111216","#d7b45a","yuvarlak"),man=("#111216","#d7b45a"),yf="#e7c25c",yk="#111216"),
 dict(id="yamal",ad="LAMINE YAMAL",no=19,kulup="Barcelona",sezon="24/25",fiyat=40,des=d_barca24,arma=arma_barca,marka="nike",mc="#e5be58",
      yaka=("#10224e","#e5be58","yuvarlak"),man=("#10224e","#e5be58"),yf="#e5be58",yk="#10224e"),
 dict(id="trossard",ad="TROSSARD",no=19,kulup="Arsenal",sezon="23/24",fiyat=30,des=d_ars,arma=arma_arsenal,marka="adidas",mc="#e9c66a",omuz="#d8b45a",
      yaka=("#f8f6f1","#c9a24a","yuvarlak"),man=("#e20613","#c9a24a"),yf="#fff",yk="#76030a"),
 dict(id="messi",ad="MESSI",no=10,kulup="Barcelona",sezon="11/12",fiyat=45,des=d_barca11,arma=arma_barca,marka="nike",mc="#f4c542",
      yaka=("#08509e","#9c0c43","yuvarlak"),man=("#9c0c43","#08509e"),yf="#ffd33d",yk="#17153f"),
 dict(id="ronaldo",ad="RONALDO",no=7,kulup="Real Madrid",sezon="16/17",fiyat=45,des=d_rm,arma=arma_rm,marka="adidas",mc="#59418f",omuz="#59418f",
      yaka=("#fbfaf7","#59418f","v"),man=("#59418f","#28b7b0"),yf="#59418f",yk="#fff"),
 dict(id="neymar",ad="NEYMAR JR",no=11,kulup="Barcelona",sezon="14/15",fiyat=40,des=d_barca14,arma=arma_barca,marka="nike",mc="#f4c542",
      yaka=("#a80b45","#0050a0","yuvarlak"),man=("#0050a0","#a80b45"),yf="#ffd33d",yk="#17153f"),
 dict(id="mbappe",ad="MBAPPÉ",no=7,kulup="Paris Saint-Germain",sezon="20/21",fiyat=40,des=d_psg,arma=arma_psg,marka="nike",mc="#fff",
      yaka=("#07204a","#d5152f","yuvarlak"),man=("#07204a","#d5152f"),yf="#fff",yk="#07204a"),
]

def forma_ic(f):
    """<defs> + forma; tüm id'ler forma adıyla önekli."""
    govde,ks,kg=f["des"]()
    o='<defs>'
    o+=f'<clipPath id="ID-g"><path d="{GOVDE}"/></clipPath><clipPath id="ID-ks"><path d="{KOL_SOL}"/></clipPath><clipPath id="ID-kg"><path d="{KOL_SAG}"/></clipPath>'
    o+=f'<clipPath id="ID-hepsi"><path d="{GOVDE}"/><path d="{KOL_SOL}"/><path d="{KOL_SAG}"/></clipPath>'
    o+='<linearGradient id="ID-yan" x1="144" x2="456" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".17" stop-color="#000" stop-opacity=".06"/><stop offset=".38" stop-color="#fff" stop-opacity=".10"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset=".84" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".36"/></linearGradient>'
    o+='<linearGradient id="ID-kol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>'
    o+='<pattern id="ID-doku" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".8" fill="#000" opacity=".13"/><circle cx="3.7" cy="3.7" r=".8" fill="#fff" opacity=".13"/></pattern>'
    o+='<filter id="ID-b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="8"/></filter></defs>'
    o+='<ellipse cx="300" cy="640" rx="158" ry="9" fill="#000" opacity=".28" filter="url(#ID-b)"/>'
    # kollar
    for yol,cid,des,sol in ((KOL_SOL,"ks",ks,True),(KOL_SAG,"kg",kg,False)):
        o+=f'<g clip-path="url(#ID-{cid})">{des}<path d="{yol}" fill="url(#ID-kol)"/></g>'
        man="M28 288 C54 309 94 323 128 326 L136 307 C102 303 66 290 37 269Z" if sol else "M572 288 C546 309 506 323 472 326 L464 307 C498 303 534 290 563 269Z"
        ic="M33 279 C60 299 98 313 132 316" if sol else "M567 279 C540 299 502 313 468 316"
        o+=p(man,f["man"][0])+p(ic,s=f["man"][1],sw=4)
    o+=f'<g clip-path="url(#ID-g)">{govde}<rect width="600" height="660" fill="url(#ID-yan)"/></g>'
    # kıvrım gölgeleri
    o+='<g clip-path="url(#ID-hepsi)"><g filter="url(#ID-b)" fill="none" stroke-linecap="round">'
    koyu=("M168 240 Q205 262 232 312","M162 282 Q190 298 206 340","M434 244 Q398 270 376 330","M440 300 Q414 318 404 352",
          "M160 500 Q222 512 268 556","M440 480 Q390 508 352 566","M196 612 Q218 560 214 522","M390 615 Q376 578 386 540",
          "M165 118 Q158 180 164 236","M435 118 Q442 180 436 236","M80 222 Q112 236 150 232","M520 222 Q488 236 450 232","M58 262 Q92 260 124 286","M542 262 Q508 260 476 286")
    o+="".join(p(d,s="#000",sw=11,ex='opacity=".19"') for d in koyu)
    for d in ("M172 256 Q207 276 236 326","M430 262 Q398 286 382 340","M164 518 Q220 530 258 570","M434 498 Q394 524 364 576","M84 206 Q114 220 150 214","M516 206 Q486 220 450 214","M212 118 Q232 150 232 185"):
        o+=p(d,s="#fff",sw=9,ex='opacity=".13"')
    o+='</g><rect width="600" height="660" fill="url(#ID-doku)"/></g>'
    if f.get("omuz"):
        o+=omuz_seritleri(f["omuz"])
    # dış hat, kesimler, dikiş
    for d in (GOVDE,KOL_SOL,KOL_SAG): o+=p(d,s="#06080d",sw=1.6,ex='stroke-opacity=".55"')
    kesim=("M172 88 C155 130 160 190 163 240","M428 88 C445 130 440 190 437 240")
    for d in kesim: o+=p(d,s="#000",sw=2,ex='opacity=".35"')
    dikis=("M177 92 C161 132 166 190 169 240 C171 330 170 430 158 594","M423 92 C439 132 434 190 431 240 C429 330 430 430 442 594",
           "M153 591 C200 610 250 618 300 618 C350 618 400 610 447 591","M153 597 C200 616 250 624 300 624 C350 624 400 616 447 597",
           "M42 262 C70 283 105 297 140 299","M558 262 C530 283 495 297 460 299","M232 67 L176 90","M368 67 L424 90")
    for d in dikis:
        o+=p(d,s="#000",sw=1.1,ex='stroke-dasharray="4 3" opacity=".34"')
        o+=f'<g transform="translate(0 1.2)">{p(d,s="#fff",sw=.8,ex="stroke-dasharray=\'4 3\' opacity=\'.35\'")}</g>'
    # yaka
    y1,y2,tip=f["yaka"]
    if tip=="v":
        ic="M236 62 C266 52 334 52 364 62 L300 120Z"; band="M236 62 L300 120 L364 62"
    else:
        ic="M236 62 C266 52 334 52 364 62 C350 92 325 104 300 104 C275 104 250 92 236 62Z"; band="M236 62 C250 92 275 104 300 104 C325 104 350 92 364 62"
    o+=p(ic,"#14161d")+p(ic,y1,ex='opacity=".42"')+p("M236 62 C266 52 334 52 364 62",s=y1,sw=9)
    o+=p(band,s="#000",sw=17,ex='opacity=".3" stroke-linejoin="round"')+p(band,s=y1,sw=13,ex='stroke-linejoin="miter"')+p(band,s=y2,sw=3.5)
    o+=r(289,63,22,12,"#e9e6dc").replace('/>',' rx="1.5" opacity=".85"/>')
    # marka + arma
    o+=(nike(230,178,f["mc"],.95) if f["marka"]=="nike" else adidas(230,176,f["mc"]))
    o+=f'<g transform="translate(372 {176 if f["id"]!="mbappe" else 170}) scale({0.82 if f["id"]=="mbappe" else 0.9})">{f["arma"]()}</g>'
    # ad + numara
    if f["id"]=="ronaldo": o+=yazi(f["ad"],300,277,54,f["yf"],maxw=232,ara=2)
    else: o+=yazi(f["ad"],300,277,54,f["yf"],maxw=262,ara=1,stroke=f["yk"],sw=8)
    o+=yazi(str(f["no"]),300,470,210,f["yf"],maxw=200,stroke=f["yk"],sw=14,dis="#000" if f["id"] in("yildiz",) else None,dsw=18)
    # numaranın üstüne hafif kumaş gölgesi
    o+='<g clip-path="url(#ID-g)" filter="url(#ID-b)" fill="none">'+p("M222 330 Q268 372 280 440",s="#000",sw=12,ex='opacity=".12"')+p("M372 300 Q340 370 352 450",s="#fff",sw=9,ex='opacity=".14"')+'</g>'
    return o.replace("ID-",f["id"]+"-")

def baslik(f): return f'{f["ad"]} {f["no"]} · {f["kulup"]} {f["sezon"]}'
def svg(f,ek=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 30 600 630" role="img" aria-label="{baslik(f)} forması"{ek}><title>{baslik(f)}</title>{forma_ic(f)}</svg>'

def yildiz(x,y,R,c="#ffcb3d"):
    pts=" ".join(f"{x+math.sin(a*math.pi/5)*(R if a%2==0 else R*.45):.1f},{y-math.cos(a*math.pi/5)*(R if a%2==0 else R*.45):.1f}" for a in range(10))
    return f'<polygon points="{pts}" fill="{c}"/>'

# ---------- çıktılar ----------
for i,f in enumerate(F,1):
    (HERE/f'{i:02d}-{f["id"]}.svg').write_text(svg(f,' width="600" height="630"'),encoding="utf-8")

KW,KH,B,U=600,780,28,190
W=4*KW+5*B; H=U+2*KH+3*B
s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'+r(0,0,W,H,"#07140f")
s+=yazi("EFSANE FORMALAR",B+8,112,96,"#f6f3e8",hiza="sol",ara=4)+yazi("8 forma · yıldızlarla açılan koleksiyon",B+10,160,34,"#7fd6a4",hiza="sol",font="Noto Sans SemiBold")
for i,f in enumerate(F):
    x=B+(i%4)*(KW+B); y=U+(i//4)*(KH+B)
    s+=f'<rect x="{x}" y="{y}" width="{KW}" height="{KH}" rx="30" fill="#10261c" stroke="#2b5a43" stroke-width="3"/>'
    s+=f'<svg x="{x}" y="{y+8}" width="600" height="630" viewBox="0 30 600 630">{forma_ic(f)}</svg>'
    s+=yazi(f["ad"],x+34,y+694,48,"#fff",hiza="sol",maxw=370)
    s+=yazi(f'{f["kulup"]} · {f["sezon"]}',x+36,y+744,30,"#a9c9b8",hiza="sol",font="Noto Sans SemiBold",maxw=380)
    s+=f'<rect x="{x+430}" y="{y+668}" width="140" height="72" rx="36" fill="#07140f" stroke="#ffcb3d" stroke-width="3"/>'+yildiz(x+470,y+704,22)+yazi(str(f["fiyat"]),x+530,y+720,44,"#ffcb3d")
s+='</svg>'
h=Rsvg.Handle.new_from_data(s.encode())
sf=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); c=cairo.Context(sf)
vp=Rsvg.Rectangle(); vp.x=0; vp.y=0; vp.width=W; vp.height=H
h.render_document(c,vp); sf.write_to_png(str(KOK/"forma_pafta.png"))

YS='<svg class="y" viewBox="-11 -11 22 22" aria-hidden="true">'+yildiz(0,0,10)+'</svg>'
kartlar="".join(f'''<button class="kart" type="button" aria-label="{baslik(f)}, {f["fiyat"]} yıldız. Büyüt">
<span class="sahne">{svg(f)}</span>
<span class="bilgi"><span><b>{f["ad"]}</b><small>{f["kulup"]} · {f["sezon"]}</small></span><span class="fiyat">{YS}{f["fiyat"]}<i class="gizli"> yıldız</i></span></span></button>
''' for f in F)
html='''<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#07140f">
<title>Efsane Formalar · Koleksiyon</title><style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f6f3e8;min-height:100vh;
background:radial-gradient(ellipse at 50% -10%,#1d5a3b,transparent 60%),repeating-linear-gradient(90deg,#08170f 0 90px,#0a1b12 90px 180px)}
header{text-align:center;padding:28px 16px 8px}
h1{font-size:clamp(28px,8vw,56px);font-weight:900;letter-spacing:.04em;text-transform:uppercase;font-stretch:condensed}
header p{color:#8fddb1;margin-top:6px;font-size:14px}
main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:14px 10px calc(30px + env(safe-area-inset-bottom));max-width:1240px;margin:auto}
@media(min-width:820px){main{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;padding:22px}}
.kart{font:inherit;color:inherit;text-align:left;cursor:pointer;display:flex;flex-direction:column;border:1px solid #2b5a43;border-radius:18px;overflow:hidden;
background:radial-gradient(circle at 50% 35%,#24523b,#0e2319 72%);box-shadow:0 8px 22px #0007;transition:transform .18s,border-color .18s}
.kart:hover,.kart:focus-visible{transform:translateY(-4px);border-color:#ffcb3d;outline:none}
.sahne{display:block;padding:6px}.sahne svg{display:block;width:100%;height:auto}
.bilgi{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:8px 10px 12px;background:#0008;flex:1}
.bilgi>span:first-child{min-width:0;max-width:100%}.bilgi b{display:block;font-size:15px;font-weight:900;line-height:1.2;overflow-wrap:anywhere}.bilgi small{display:block;color:#a9c9b8;font-size:11px}
.fiyat{display:flex;align-items:center;gap:4px;font-weight:900;color:#ffcb3d;border:1px solid #ffcb3d;border-radius:99px;padding:3px 9px}
.y{width:15px;height:15px}.gizli{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
dialog{margin:auto;width:min(96vw,620px,calc((100dvh - 120px)*.95));max-height:98dvh;border:1px solid #ffcb3d;border-radius:22px;color:inherit;background:radial-gradient(circle at 50% 35%,#2a5e43,#0b1d14 75%);overflow:auto}
dialog[open]{animation:ac .25s ease-out}@keyframes ac{from{transform:scale(.8);opacity:0}}
dialog::backdrop{background:#000c}
#kapat{position:absolute;top:8px;right:8px;width:44px;height:44px;border-radius:50%;border:0;background:#000a;color:#fff;font-size:24px;cursor:pointer}
dialog .bilgi{padding:14px 18px}dialog .bilgi b{font-size:22px}dialog .bilgi small{font-size:14px}
@media(max-width:819px){.kart .bilgi{flex-direction:column;align-items:flex-start;justify-content:flex-start}.kart .bilgi b{font-size:14px}}
html:has(dialog[open]){overflow:hidden}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>
<header><h1>Efsane Formalar</h1><p>8 forma. Büyütmek için formaya dokun.</p></header>
<main>
__KARTLAR__</main>
<dialog id="d" aria-label="Büyük forma"><button id="kapat" type="button" aria-label="Kapat">×</button><div class="sahne" id="ds"></div><div class="bilgi" id="db"></div></dialog>
<script>
const d=document.getElementById('d'),ds=document.getElementById('ds'),db=document.getElementById('db');let acik=null;
// SVG kopyalanmaz, taşınır: id'ler tekil kalır.
function geri(){if(!acik)return;acik.querySelector('.sahne').append(ds.firstElementChild);acik.style.minHeight='';acik=null}
document.querySelectorAll('.kart').forEach(k=>k.onclick=()=>{geri();k.style.minHeight=k.offsetHeight+'px';acik=k;ds.append(k.querySelector('.sahne svg'));db.innerHTML=k.querySelector('.bilgi').innerHTML;d.showModal()});
d.addEventListener('close',geri);
document.getElementById('kapat').onclick=()=>d.close();
d.onclick=e=>{if(e.target===d)d.close()};
</script></body></html>
'''.replace("__KARTLAR__",kartlar)
(KOK/"index.html").write_text(html,encoding="utf-8")
print(W,H,len(html))

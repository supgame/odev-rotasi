#!/usr/bin/env python3
"""18–21 Aralık yerel defterini Ödev Rotası ödevi olarak paketler.

Kullanım:
    python3 scripts/defter-paketle.py <paket-dizini> [--cikti .check] [--hashes src/workbook/hashes.ts]

Paket dizini salt okunur kullanılır. Çıktılar:
    <cikti>/3-defter.json, <cikti>/4-defter.json   (Git dışı; soru metni ve anahtar içerir)
    src/workbook/hashes.ts                          (yalnız SHA-256 özetleri)

Öğrenci HTML'i olduğu gibi kalır; yalnız köprü eklenir: CSP sıkılaştırma, sayfa içi
bağlantı düzeltmesi, ana pencereyle postMessage köprüsü ve “Öğretmenime gönder” paneli.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import sys
from pathlib import Path

SURUM = 'aralik18-v1'
REPO = Path(__file__).resolve().parent.parent

BASLIK = {
    3: 'Matematik Türkçe ve Fen Bilimleri 18.12.26–21.12.26 Saatler, kesirler, büyük harfler / Zıt anlam, kayaçlar ve fosiller',
    4: 'Matematik Türkçe ve Fen Bilimleri 18.12.26–21.12.26 Çarpma, çıkarma, atasözleri / Deyimler, dengeli beslenme ve Dünya’nın hareketleri',
}
SAYI = {3: 70, 4: 77}
HARF = {'A': 0, 'B': 1, 'C': 2}

# ---------------------------------------------------------------- köprü
KOPRU_CSS = r"""<style id="odev-kopru-stil">
#odev-gonder { position: sticky; top: 0; z-index: 50; background: #fffaf0; border-bottom: 2px solid #e3d5b5;
  box-shadow: 0 6px 18px rgba(20,62,68,.12); }
.defter .ozet li { text-wrap: pretty; }
#odev-gonder > div { max-width: 70rem; margin: 0 auto; padding: .75rem 1.125rem; box-sizing: border-box;
  display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; }
#odev-gonder p { margin: 0; flex: 1 1 16rem; font-size: 1rem; line-height: 1.4; }
#odev-gonder .og-dugmeler { display: flex; flex-wrap: wrap; gap: .5rem; }
#odev-gonder button { font: inherit; font-weight: 700; font-size: 1.05rem; min-height: 2.9rem; padding: .55rem 1.2rem;
  border-radius: .7rem; cursor: pointer; border: 2px solid #1f6f6a; }
#odev-gonder .og-ana { background: #1f6f6a; color: #fff; }
#odev-gonder .og-ikinci { background: #fff; color: #1f6f6a; }
#odev-gonder button:disabled { opacity: .6; cursor: progress; }
#odev-gonder button:focus-visible { outline: 3px solid #efae58; outline-offset: 2px; }
#odev-gonder [data-og-durum] { flex-basis: 100%; font-weight: 700; color: #143e44; }
#odev-gonder [data-og-durum].og-hata { color: #b3261e; }
#odev-gonder [data-og-durum]:empty { display: none; }
</style>
"""

KOPRU_PANEL = """<div id="odev-gonder" hidden>
<div data-og-ilk><p><strong>Yanıtların hazır.</strong> İstersen önce yanıtlarına dönüp değiştirebilirsin. Oyunu oynamadan da gönderebilirsin.</p>
<span class="og-dugmeler"><button type="button" class="og-ana" data-og-gonder>Öğretmenime gönder</button></span></div>
<div data-og-onay hidden><p><strong>Yanıtların öğretmenine gönderilsin mi?</strong></p>
<span class="og-dugmeler"><button type="button" class="og-ana" data-og-evet>Evet, gönder</button><button type="button" class="og-ikinci" data-og-vazgec>Vazgeç</button></span></div>
<div style="padding-block:0"><p data-og-durum role="status" aria-live="polite"></p></div>
</div>
"""

KOPRU_JS = r"""<script id="odev-kopru">
// Ödev Rotası köprüsü: yanıt taslağı ve gönderim ana pencereyle postMessage üzerinden gider.
// Bu dosyada öğrenci kimliği, ödev kimliği veya cevap anahtarı yoktur.
(() => {
  'use strict';
  const ANA = window.parent;
  const SURUM = '__SURUM__';
  const $ = id => document.getElementById(id);
  const defter = $('defter'), ozet = $('ozet'), panel = $('odev-gonder');
  if (!defter || !ozet || !panel) return;
  const sorular = [...defter.querySelectorAll('.soru')];
  const alanlar = s => [...s.querySelectorAll('input, textarea, .sozcukler button')];
  const bagli = ANA && ANA !== window;
  let basladi = false, yukleniyor = false, gonderiliyor = false, onizleme = false;
  // Sunucu da yanıtta en az bir harf ya da rakam arar.
  const HARFRAKAM = /[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/;

  // srcdoc içinde "#x" ana uygulamanın adresine çözülür; sayfa içinde kalsın.
  document.addEventListener('click', e => {
    const a = e.target instanceof Element && e.target.closest('a[href]');
    if (!a) return;
    const h = a.getAttribute('href') || '';
    e.preventDefault();
    if (!h.startsWith('#')) return;
    const id = decodeURIComponent(h.slice(1));
    const hedef = id ? document.getElementById(id) : document.body;
    if (!hedef) return;
    hedef.scrollIntoView({ block: 'start' });
    if (hedef.hasAttribute('tabindex') || /^(BUTTON|INPUT|TEXTAREA|SELECT|A)$/.test(hedef.tagName)) {
      hedef.focus({ preventScroll: true });
    }
  }, true);

  if (!bagli) return;
  const yolla = m => { m.kaynak = 'odev-defter'; ANA.postMessage(m, '*'); };

  function durum() {
    const o = {};
    for (const s of sorular) {
      o[s.id] = alanlar(s).map(a => {
        if (a.type === 'radio' || a.type === 'checkbox') return a.checked;
        if (a.dataset.ilk !== undefined) return a.getAttribute('aria-pressed') === 'true';
        return a.value;
      });
    }
    return o;
  }

  function harf(b, degisik) {
    b.textContent = degisik ? b.dataset.ilk.replace(/\p{L}/u, h => {
      const buyuk = h.toLocaleUpperCase('tr-TR');
      return h === buyuk ? h.toLocaleLowerCase('tr-TR') : buyuk;
    }) : b.dataset.ilk;
    b.setAttribute('aria-pressed', String(degisik));
  }

  function geriYukle(d) {
    if (!d || typeof d !== 'object') return;
    yukleniyor = true;
    try {
      for (const s of sorular) {
        const v = d[s.id], g = alanlar(s);
        if (!Array.isArray(v) || v.length !== g.length) continue;
        const uygun = g.every((a, j) => (a.type === 'radio' || a.type === 'checkbox' || a.dataset.ilk !== undefined)
          ? typeof v[j] === 'boolean' : typeof v[j] === 'string');
        if (!uygun) continue;
        g.forEach((a, j) => {
          const x = v[j];
          if (a.type === 'radio' || a.type === 'checkbox') a.checked = x;
          else if (a.dataset.ilk !== undefined) harf(a, x);
          else {
            const en = a.maxLength > 0 ? a.maxLength : 1200;
            a.value = a.inputMode === 'numeric' ? x.replace(/\D/g, '').slice(0, en) : x.slice(0, en);
          }
        });
        // Defterin kendi dinleyicisi sayaçları, saat ibrelerini ve uyarıları yeniler.
        g[0]?.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } finally { yukleniyor = false; }
  }

  const iki = x => String(x).padStart(2, '0');

  function yanit(s) {
    const sec = s.querySelector('input[type="radio"]:checked');
    switch (s.dataset.kind) {
      case 'choice': return sec ? Number(sec.value) : null;
      case 'align': return sec ? 'Çarpanı yazdığı yer: ' + (sec.getAttribute('aria-label') || ('sütun ' + (Number(sec.value) + 1))) + '.' : null;
      case 'boya': {
        const p = [...s.querySelectorAll('[data-boya-parca]')];
        const b = p.flatMap((x, i) => x.checked ? [i + 1] : []);
        return b.length ? `${p.length} eş parçadan ${b.length} tanesini boyadı (boyadığı parçalar: ${b.join(', ')}).` : null;
      }
      case 'kur': {
        const h = s.querySelector('[data-kur-saat]:checked'), m = s.querySelector('[data-kur-dakika]:checked');
        if (!h || !m) return null;
        const dk = Number(m.value);
        return `Kurduğu saat: ${iki(h.value)}.${iki(dk)} (akrep için ${h.value}, yelkovan için ${dk === 0 ? 12 : dk / 5} seçildi).`;
      }
      case 'time': {
        const sa = s.querySelector('[data-alan="saat"]').value.trim(), dk = s.querySelector('[data-alan="dakika"]').value.trim();
        return sa && dk ? `Yazdığı saat: ${iki(sa)}.${iki(dk)}` : null;
      }
      case 'uzun': {
        const g = [...s.querySelectorAll('input')];
        if (!g.every(i => i.value.trim())) return null;
        return g.map(i => `${i.getAttribute('aria-label') || 'Kutu'}: ${i.value.trim()}`).join('; ');
      }
      case 'product':
      case 'fark': {
        const v = s.querySelector('input').value.trim();
        return v ? 'Sonuç: ' + v : null;
      }
      case 'write': { const v = s.querySelector('textarea').value.trim(); return HARFRAKAM.test(v) ? v : null; }
      case 'edit': {
        const satirlar = [...s.querySelectorAll('.sozcukler > div')].map(d => [...d.children].map(b => b.textContent).join(' '));
        const degisen = [...s.querySelectorAll('.sozcukler button[aria-pressed="true"]')].map(b => `${b.dataset.ilk} → ${b.textContent}`);
        if (!degisen.length) return null;
        return `Düzelttiği hâli: “${satirlar.join(' / ')}” (değiştirdiği sözcükler: ${degisen.join(', ')})`;
      }
    }
    return null;
  }

  function yanitlar() {
    const o = {};
    for (const s of sorular) {
      let v = yanit(s);
      if (typeof v === 'string') v = v.slice(0, 1200);
      if (v === null || v === '' || (typeof v === 'number' && !Number.isInteger(v))) return { eksik: s };
      o[s.id] = v;
    }
    return { o };
  }

  const ilk = panel.querySelector('[data-og-ilk]'), onay = panel.querySelector('[data-og-onay]');
  const gonderBtn = panel.querySelector('[data-og-gonder]'), evet = panel.querySelector('[data-og-evet]'), vazgec = panel.querySelector('[data-og-vazgec]');
  const yazi = panel.querySelector('[data-og-durum]');
  function bildir(t, hata) { yazi.textContent = t; yazi.classList.toggle('og-hata', !!hata); }
  function onayKapat() { onay.hidden = true; ilk.hidden = false; }

  gonderBtn.addEventListener('click', () => {
    if (gonderiliyor) return;
    bildir('');
    ilk.hidden = true; onay.hidden = false;
    evet.focus({ preventScroll: true });
  });
  vazgec.addEventListener('click', () => { onayKapat(); gonderBtn.focus({ preventScroll: true }); });
  evet.addEventListener('click', () => {
    if (gonderiliyor) return;
    const { o, eksik } = yanitlar();
    if (!o) {
      onayKapat();
      if (eksik && eksik.dataset.kind === 'write') {
        const dn = $('don');
        if (dn) dn.click();
        const u = eksik.querySelector('.uyari');
        if (u) u.textContent = 'Yanıtında en az bir harf ya da rakam olmalı. Noktalama işaretleri tek başına yetmez.';
        eksik.focus({ preventScroll: true });
        eksik.scrollIntoView({ block: 'start' });
        return;
      }
      bildir('Bir soru boş kalmış. Yanıtlarına dönüp tamamla.', true);
      return;
    }
    gonderiliyor = true;
    evet.disabled = vazgec.disabled = gonderBtn.disabled = true;
    bildir('Gönderiliyor…');
    yolla({ tur: 'gonder', yanitlar: o });
  });

  // Özet açıkken panel görünür; deftere dönünce saklanır, yanıtlar değiştirilebilir.
  const esle = () => {
    panel.hidden = ozet.hidden;
    if (ozet.hidden && !gonderiliyor) { onayKapat(); }
  };
  new MutationObserver(esle).observe(ozet, { attributes: true, attributeFilter: ['hidden'] });
  esle();

  let bekleyen = 0;
  const taslak = () => {
    if (!basladi || yukleniyor) return;
    clearTimeout(bekleyen);
    bekleyen = setTimeout(() => yolla({ tur: 'taslak', durum: durum() }), 150);
  };
  for (const tur of ['input', 'change', 'click', 'focusout']) defter.addEventListener(tur, taslak);
  addEventListener('pagehide', () => { if (basladi) { clearTimeout(bekleyen); yolla({ tur: 'taslak', durum: durum() }); } });

  addEventListener('message', e => {
    if (e.source !== ANA) return;
    const m = e.data;
    if (!m || typeof m !== 'object' || m.kaynak !== 'odev-rotasi') return;
    if (m.tur === 'baslat' && !basladi) {
      geriYukle(m.taslak);
      basladi = true;
      if (m.onizleme === true) {
        onizleme = true;
        gonderBtn.textContent = 'Denemeyi bitir';
        evet.textContent = 'Sonucu göster';
        ilk.querySelector('p').innerHTML = '<strong>Deneme yanıtların hazır.</strong> Yanıtların yalnızca bu önizlemede kalır.';
        onay.querySelector('p').innerHTML = '<strong>Deneme sonucunu gösterelim mi?</strong> Yanıtların yalnız önizlemede kalır.';
      }
    } else if (m.tur === 'gonderim' && gonderiliyor) {
      if (m.sonuc === 'tamam') {
        bildir(onizleme ? 'Deneme bitti. Yanıtların önizlemede kaldı.' : 'Gönderildi. Teşekkürler!');
        return;
      }
      gonderiliyor = false;
      evet.disabled = vazgec.disabled = gonderBtn.disabled = false;
      onayKapat();
      gonderBtn.textContent = onizleme ? 'Denemeyi bitir' : 'Tekrar gönder';
      bildir((typeof m.mesaj === 'string' && m.mesaj ? m.mesaj.slice(0, 200) : 'Gönderilemedi.') + ' Yanıtların duruyor, tekrar deneyebilirsin.', true);
    }
  });

  yolla({ tur: 'hazir', surum: SURUM, sorular: sorular.map(s => s.id) });
})();
</script>
"""

CSP_ESKI = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:"
CSP_YENI = CSP_ESKI + "; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'"


def bir_kez(metin: str, eski: str, yeni: str) -> str:
    if metin.count(eski) != 1:
        raise SystemExit(f'Köprü noktası bir kez bulunmalı: {eski[:60]!r} ({metin.count(eski)})')
    return metin.replace(eski, yeni)


def kopru(ham: str) -> str:
    h = bir_kez(ham, "case 'write': return s.querySelector('textarea').value.trim() !== '';", "case 'write': return /[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/.test(s.querySelector('textarea').value);")
    h = bir_kez(h, "uyar(eksik, 'Bu soruyu henüz tamamlamadın.');", "uyar(eksik, eksik.dataset.kind === 'write' ? 'Yanıtına en az bir harf ya da rakam yaz.' : 'Bu soruyu henüz tamamlamadın.');")
    h = bir_kez(h, f'content="{CSP_ESKI}"', f'content="{CSP_YENI}"')
    h = bir_kez(h, '</head>', KOPRU_CSS + '</head>')
    h = bir_kez(h, '<div class="defter" id="ozet" hidden>', KOPRU_PANEL + '<div class="defter" id="ozet" hidden>')
    h = bir_kez(h, '</body>', KOPRU_JS.replace('__SURUM__', SURUM) + '</body>')
    return h


# ---------------------------------------------------------------- sorular
def duz(parca: str) -> str:
    parca = re.sub(r'<svg.*?</svg>', ' ', parca, flags=re.S)
    parca = re.sub(r'<[^>]+>', ' ', parca)
    return re.sub(r'\s+', ' ', html.unescape(parca)).strip()


def kaynak_sorular(paket: Path, sinif: int) -> tuple[dict, dict]:
    sorular, dersler = {}, {}
    for ad in (f'{sinif}.json', f'{sinif}ek.json'):
        veri = json.loads((paket / 'kaynak' / ad).read_text(encoding='utf-8'))
        for ders in veri['lessons'] if isinstance(veri, dict) else veri:
            for q in ders['questions']:
                if q['id'] in sorular:
                    raise SystemExit(f'Yinelenen soru: {q["id"]}')
                sorular[q['id']] = q
                dersler[q['id']] = ders
    return sorular, dersler


def secenek_metni(x) -> str:
    if isinstance(x, list) and len(x) == 2:
        return f'Saati {x[0]:02d}.{x[1]:02d} gösteren kadran'
    if isinstance(x, str) and x.strip():
        return x.strip()
    raise SystemExit(f'Seçenek okunamadı: {x!r}')


def soru_metni(q: dict, ders: dict, makale: str) -> str:
    olay = re.search(r'<p class="olay">(.*?)</p>', makale, re.S)
    istek = re.search(r'<p class="istek"[^>]*>(.*?)</p>', makale, re.S)
    if not istek:
        raise SystemExit(f'İstek yok: {q["id"]}')
    konu = ders['title'].strip()
    parcalar = [f'{ders["subject"]} – {konu}' + ('' if konu[-1] in '.?!' else '.')]
    if olay:
        parcalar.append(duz(olay.group(1)))
    if 'initial' in q:
        parcalar.append('Düzeltilecek not: “' + ' / '.join(q['initial'].split('\n')) + '”')
    if 'mul' in q:
        parcalar.append(f'İşlem: {q["mul"][0]} × {q["mul"][1]}.')
    if 'sub' in q:
        parcalar.append(f'İşlem: {q["sub"][0]} − {q["sub"][1]}.')
    if 'satirlar' in q:
        parcalar.append('Defterdeki ara sonuçlar: ' + ', '.join(map(str, q['satirlar'])) + '.')
    if q['kind'] == 'boya':
        parcalar.append(f'Şerit {q["parca"]} eş parçaya bölünmüş.')
    if 'label' in q:
        parcalar.append(f'({q["label"]})')
    parcalar.insert(2 if olay else 1, duz(istek.group(1)))
    metin = ' '.join(p for p in parcalar if p)
    if q.get('prompt') and duz(q['prompt']) not in metin:
        raise SystemExit(f'HTML isteği kaynakla uyuşmuyor: {q["id"]}')
    return metin


YASAK = [
    r'\bfetch\s*\(', r'XMLHttpRequest', r'WebSocket', r'sendBeacon', r'EventSource', r'\bimport\s*\(',
    r'data-(dogru|cevap|anahtar|answer|key)\b', r'https?://(?!www\.w3\.org/)', r'student_?id', r'assignment_?id',
    r'secenek-karsilastirma', r'localStorage\.setItem\(\s*[\'"]odev-rotasi:defter',
]


def paketle(paket: Path, sinif: int, anahtar: dict) -> dict:
    ham = (paket / f'{sinif}-sinif.html').read_text(encoding='utf-8')
    kaynak, dersler = kaynak_sorular(paket, sinif)
    makaleler = re.findall(r'<article class="soru" id="([^"]+)" data-kind="([^"]+)"[^>]*>(.*?)</article>', ham, re.S)
    if len(makaleler) != SAYI[sinif]:
        raise SystemExit(f'{sinif}. sınıf: {len(makaleler)} soru, beklenen {SAYI[sinif]}')
    if {m[0] for m in makaleler} != set(kaynak):
        raise SystemExit(f'{sinif}. sınıf: HTML ve kaynak soru kimlikleri farklı')

    sorular = []
    secimli = 0
    for sid, tur, makale in makaleler:
        q, ders = kaynak[sid], dersler[sid]
        if q['kind'] != tur:
            raise SystemExit(f'{sid}: tür farklı ({q["kind"]} / {tur})')
        satir = {'id': sid}
        if tur == 'choice':
            if sid not in anahtar:
                raise SystemExit(f'{sid}: anahtar yok')
            secenekler = [secenek_metni(x) for x in q['options']]
            radyolar = re.findall(r'<input type="radio" name="' + re.escape(sid) + r'-y" value="(\d+)"', makale)
            if radyolar != [str(i) for i in range(len(secenekler))]:
                raise SystemExit(f'{sid}: HTML seçenek sırası kaynakla uyuşmuyor')
            for i, x in enumerate(q['options']):
                if isinstance(x, str):
                    span = re.search(r'value="' + str(i) + r'" autocomplete="off"><span>(.*?)</span>', makale, re.S)
                    if not span or duz(span.group(1)) != duz(x):
                        raise SystemExit(f'{sid}: {i}. seçenek metni HTML ile uyuşmuyor')
            cevap = HARF[anahtar[sid]]
            if cevap >= len(secenekler):
                raise SystemExit(f'{sid}: anahtar seçenek dışında')
            satir.update(type='mc', text=soru_metni(q, ders, makale), options=secenekler, answer=cevap)
            secimli += 1
        else:
            if sid in anahtar:
                raise SystemExit(f'{sid}: seçimli olmayan soruda anahtar var')
            satir.update(type='open', text=soru_metni(q, ders, makale), options=[])
        sorular.append(satir)

    beklenen = {k for k in anahtar if k.startswith(str(sinif)) and k[1] != 'O'}
    if beklenen != {s['id'] for s in sorular if s['type'] == 'mc'}:
        raise SystemExit(f'{sinif}. sınıf: anahtar kimlikleri seçimli sorularla uyuşmuyor')

    defter = kopru(ham)
    for desen in YASAK:
        if re.search(desen, defter, re.I):
            raise SystemExit(f'{sinif}. sınıf HTML yasak içerik: {desen}')
    for s in sorular:
        if s['type'] == 'mc':
            # Doğru seçeneğin metni, değerle birlikte HTML'de işaretli olmamalı.
            if re.search(r'name="' + re.escape(s['id']) + r'-y"[^>]*\b(checked|data-[a-z]+)', defter):
                raise SystemExit(f'{s["id"]}: seçenekte işaret var')
    sorular[0]['defterSurum'] = SURUM
    sorular[0]['defterHtml'] = defter
    return {'grade': sinif, 'title': BASLIK[sinif], 'questions': sorular}, secimli


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('paket', type=Path)
    ap.add_argument('--cikti', type=Path, default=REPO / '.check')
    ap.add_argument('--hashes', type=Path, default=REPO / 'src' / 'workbook' / 'hashes.ts')
    a = ap.parse_args()
    paket = a.paket.resolve()

    anahtar = json.loads((paket / 'kontrol' / 'secenek-karsilastirma.json').read_text(encoding='utf-8'))
    if any(v not in HARF for v in anahtar.values()):
        raise SystemExit('Anahtarda A/B/C dışı değer var')

    a.cikti.mkdir(parents=True, exist_ok=True)
    html_ozet, paket_ozet, toplam_secimli = {}, {}, 0
    for sinif in (3, 4):
        veri, secimli = paketle(paket, sinif, anahtar)
        toplam_secimli += secimli
        dosya = a.cikti / f'{sinif}-defter.json'
        dosya.write_text(json.dumps(veri, ensure_ascii=False, indent=1), encoding='utf-8')
        html_ozet[sinif] = hashlib.sha256(veri['questions'][0]['defterHtml'].encode('utf-8')).hexdigest()
        paket_ozet[sinif] = hashlib.sha256(dosya.read_bytes()).hexdigest()
        print(f'{dosya}: {len(veri["questions"])} soru, {secimli} seçimli, html {html_ozet[sinif][:12]}…, json {paket_ozet[sinif][:12]}…')
    if toplam_secimli != 53:
        raise SystemExit(f'Seçimli soru sayısı 53 olmalı, {toplam_secimli} bulundu')

    a.hashes.parent.mkdir(parents=True, exist_ok=True)
    a.hashes.write_text(
        '// scripts/defter-paketle.py üretir; elle değiştirme.\n'
        f"// Sürüm {SURUM}. htmlHashes: öğrenci defter HTML'i (UTF-8), packageHashes: .check/<sınıf>-defter.json ham baytları.\n"
        f"export const htmlHashes = {{ 3: '{html_ozet[3]}', 4: '{html_ozet[4]}' }} as const\n"
        f"export const packageHashes = {{ 3: '{paket_ozet[3]}', 4: '{paket_ozet[4]}' }} as const\n",
        encoding='utf-8',
    )
    print(f'{a.hashes} yazıldı')


if __name__ == '__main__':
    sys.exit(main())

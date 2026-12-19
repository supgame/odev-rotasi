// Ödev Rotası tek soru köprüsü. Hash doğrulandıktan sonra defterin sonuna eklenir.
// Öğrenci bilgisi taşımaz; yanıtları defterin kendi işlevleriyle (yanitli, yanit) okur.
(() => {
  'use strict';
  const ANA = window.parent;
  const K = window.__orKopru, D = window.__orDefter;
  if (!K || !D || !ANA || ANA === window) return;
  const $ = id => document.getElementById(id);
  const defter = $('defter'), ozet = $('ozet');
  if (!defter || !ozet) return;
  document.documentElement.classList.add('or-tek');
  const dersler = [...defter.querySelectorAll('.ders')];
  const sorular = [...defter.querySelectorAll('.soru')];
  const yolla = m => { m.kaynak = 'odev-defter'; ANA.postMessage(m, '*'); };
  const EN = 1200;
  let basladi = false, son = '';

  const yaz = v => String(v ?? '').trim();
  // Birden çok alanlı sorularda yarım kalan giriş: teslim edilmez, yalnız ilerleme için.
  function kismi(s) {
    switch (s.dataset.kind) {
      case 'time': {
        const sa = yaz(s.querySelector('[data-alan="saat"]')?.value), dk = yaz(s.querySelector('[data-alan="dakika"]')?.value);
        return sa || dk ? `Saat: ${sa || '—'}, dakika: ${dk || '—'}` : null;
      }
      case 'kur': {
        const h = s.querySelector('[data-kur-saat]:checked'), m = s.querySelector('[data-kur-dakika]:checked');
        if (!h && !m) return null;
        const dk = m ? Number(m.value) : 0;
        return `Akrep: ${h ? h.value : 'kurulmadı'}, yelkovan: ${m ? (dk === 0 ? 12 : dk / 5) : 'kurulmadı'}`;
      }
      case 'uzun': {
        const g = [...s.querySelectorAll('input')];
        if (!g.some(i => yaz(i.value))) return null;
        return g.map(i => `${i.getAttribute('aria-label') || 'Kutu'}: ${yaz(i.value) || '—'}`).join('; ');
      }
    }
    return null;
  }

  function tamMi(s, v) {
    if (!D.yanitli(s)) return false;
    if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 9;
    return typeof v === 'string' && v.length > 0 && v.trim() !== '';
  }

  // Bütün harita: tam yanıt, yarım (partial) ya da hiç (boş/geçersiz).
  function harita() {
    const o = {};
    for (const s of sorular) {
      let v = K.yanit(s);
      if (typeof v === 'string') v = v.slice(0, EN);
      if (tamMi(s, v)) { o[s.id] = v; continue; }
      const t = kismi(s);
      // Tüm alanlar dolu ama geçersizse dışarıda kalır.
      if (t && !(s.dataset.kind === 'time' && !t.includes('—'))) o[s.id] = { partial: t.slice(0, EN) };
    }
    return o;
  }

  function bildir(ilk) {
    const h = harita(), j = JSON.stringify(h);
    if (!ilk && j === son) return;
    son = j;
    yolla({ tur: 'ilerleme', harita: h, ilk: !!ilk });
  }

  function bak(e) {
    const s = e.target instanceof Element && e.target.closest('.soru');
    if (!s || !basladi) return;
    const r = e.target.getBoundingClientRect(), b = document.body.getBoundingClientRect();
    const x = b.width ? ((r.left + r.width / 2) / b.width) * 2 - 1 : 0;
    const y = b.height ? (r.top + r.height / 2) / b.height : .5;
    yolla({ tur: 'bak', x: Math.max(-1, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) });
  }

  for (const tur of ['input', 'change', 'click', 'focusout']) {
    defter.addEventListener(tur, e => {
      if (!basladi) return;
      bildir(false);
      if (tur !== 'focusout') bak(e);
    });
  }

  function goster(id) {
    const s = sorular.find(x => x.id === id);
    if (!s) return;
    for (const x of sorular) x.toggleAttribute('data-or-aktif', x === s);
    for (const d of dersler) d.toggleAttribute('data-or-aktif', d.contains(s));
    if (!defter.hidden) window.scrollTo(0, 0);
    olc();
  }

  let boy = 0;
  function olc() {
    const h = Math.ceil(document.body.getBoundingClientRect().height);
    if (h > 20 && Math.abs(h - boy) >= 1) { boy = h; yolla({ tur: 'boy', h }); }
  }
  new ResizeObserver(olc).observe(document.body);

  // Özgün "Çalışmayı bitir" denetimi defteri gizler; gizlemezse eksik soru vardır.
  new MutationObserver(() => yolla({ tur: 'asama', ad: ozet.hidden ? 'defter' : 'ozet' }))
    .observe(ozet, { attributes: true, attributeFilter: ['hidden'] });

  addEventListener('message', e => {
    if (e.source !== ANA) return;
    const m = e.data;
    if (!m || typeof m !== 'object' || m.kaynak !== 'odev-rotasi') return;
    if (m.tur === 'baslat' && !basladi) {
      // Köprünün kendi dinleyicisi taslağı önce geri yükledi; ilk anlık görüntü ondan sonra gider.
      basladi = true;
      bildir(true);
    } else if (m.tur === 'goster' && typeof m.id === 'string') {
      goster(m.id);
    } else if (m.tur === 'bitir') {
      const b = $('bitir');
      if (!b || !ozet.hidden) return;
      b.click();
      if (ozet.hidden) {
        const eksik = sorular.find(s => !D.yanitli(s));
        yolla({ tur: 'eksik', id: eksik ? eksik.id : null });
      }
    } else if (m.tur === 'deftereDon') {
      const d = $('don');
      if (d && !ozet.hidden) d.click();
    }
  });

  yolla({
    tur: 'yapi',
    konular: dersler.map(d => {
      const h2 = d.querySelector('h2');
      const ders = yaz(h2 && h2.querySelector('span') && h2.querySelector('span').textContent);
      const tum = yaz(h2 && h2.textContent);
      return { ders, baslik: tum.startsWith(ders) ? tum.slice(ders.length).trim() : tum, ids: [...d.querySelectorAll('.soru')].map(s => s.id) };
    }),
  });
})();

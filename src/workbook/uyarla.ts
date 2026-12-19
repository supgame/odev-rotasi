import tekSoruCss from './tekSoru.iframe.css?raw'
import tekSoruJs from './tekSoru.iframe.js?raw'

// Hash doğrulandıktan SONRA, yalnız bellekte: kayıtlı ödev HTML'i değişmez.
// Her ek noktası tam bir kez bulunmalı; bulunmazsa defter açılmaz (yanlış yere ekleme yapılmaz).
function birKez(metin: string, eski: string, yeni: string): string {
  const i = metin.indexOf(eski)
  if (i < 0 || metin.indexOf(eski, i + 1) >= 0) throw new Error('Defter bu sürümle uyarlanamadı.')
  return metin.slice(0, i) + yeni + metin.slice(i + eski.length)
}

function guvenli(ek: string, etiket: 'script' | 'style'): string {
  if (new RegExp('</' + etiket, 'i').test(ek)) throw new Error('Defter eki geçersiz.')
  return ek
}

export function uyarla(html: string): string {
  let h = html
  // Defterin özgün denetimi (yanitli) tek soru köprüsüne açılır.
  h = birKez(h, '  kaydiOku();\n  yenile();\n})();',
    '  kaydiOku();\n  yenile();\n  window.__orDefter = Object.freeze({ yanitli });\n})();')
  // Gönderim köprüsünün yanıt okuyucusu (yanit) ilerleme için açılır.
  h = birKez(h, "  yolla({ tur: 'hazir', surum: SURUM, sorular: sorular.map(s => s.id) });\n})();",
    "  window.__orKopru = Object.freeze({ yanit });\n  yolla({ tur: 'hazir', surum: SURUM, sorular: sorular.map(s => s.id) });\n})();")
  // Taslak beklemeden gider: yerel kayıt anında güncellenir.
  h = birKez(h, "bekleyen = setTimeout(() => yolla({ tur: 'taslak', durum: durum() }), 150);",
    "yolla({ tur: 'taslak', durum: durum() });")
  h = birKez(h, '</head>', `<style id="or-tek-stil">\n${guvenli(tekSoruCss, 'style')}</style>\n</head>`)
  h = birKez(h, '</body>', `<script id="or-tek">\n${guvenli(tekSoruJs, 'script')}</script>\n</body>`)
  return h
}

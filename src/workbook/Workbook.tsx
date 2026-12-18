import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { errText } from '../data/types'
import { htmlHashes } from './hashes'

export type WorkbookAnswers = Record<string, number | string>

export interface WorkbookProps {
  grade: 3 | 4
  loadHtml: () => Promise<string>
  studentId: string
  assignmentId: string
  preview: boolean
  onCancel: () => void
  onSubmit: (answers: WorkbookAnswers) => Promise<void>
}

const SURUM = 'aralik18-v1'
const ACIK_EN_UZUN = 1200

// Yalnız soru kimlikleri (soru metni ve anahtar repoda tutulmaz). HTML sırasıyla.
const BOLUMLER: Record<3 | 4, [string, number][]> = {
  3: [['M', 18], ['K', 12], ['T', 11], ['Z', 11], ['F', 8], ['P', 10]],
  4: [['M', 24], ['C', 13], ['T', 11], ['D', 11], ['F', 8], ['Y', 10]],
}
const kimlikler = (g: 3 | 4) =>
  BOLUMLER[g].flatMap(([harf, n]) => Array.from({ length: n }, (_, i) => `${g}${harf}${i + 1}`))

type Taslak = Record<string, (boolean | string)[]>
interface KayitliTaslak { surum: string; hash: string; durum: Taslak }

// Öğretmen önizlemesi yalnız bu sekmenin belleğinde tutulur, hiçbir yere yazılmaz.
const onizlemeBellegi = new Map<string, Taslak>()

const taslakAnahtari = (g: 3 | 4, ogrenci: string, odev: string) =>
  `odev-rotasi:defter-taslak:${SURUM}:${g}:${ogrenci}:${odev}`

function taslakGecerli(v: unknown, g: 3 | 4): v is Taslak {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const izinli = new Set(kimlikler(g))
  for (const [k, alanlar] of Object.entries(v)) {
    if (!izinli.has(k) || !Array.isArray(alanlar) || alanlar.length > 64) return false
    for (const a of alanlar) {
      if (typeof a === 'string') { if (a.length > ACIK_EN_UZUN) return false }
      else if (typeof a !== 'boolean') return false
    }
  }
  return true
}

function yanitlariDogrula(v: unknown, g: 3 | 4): WorkbookAnswers | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const ids = kimlikler(g)
  const kaynak = v as Record<string, unknown>
  if (Object.keys(kaynak).length !== ids.length) return null
  const sonuc: WorkbookAnswers = {}
  for (const id of ids) {
    const x = kaynak[id]
    if (typeof x === 'number') {
      if (!Number.isInteger(x) || x < 0 || x > 9) return null
    } else if (typeof x === 'string') {
      if (x.length < 1 || x.length > ACIK_EN_UZUN || !x.trim()) return null
    } else return null
    sonuc[id] = x
  }
  return sonuc
}

async function sha256Hex(metin: string): Promise<string> {
  const veri = new TextEncoder().encode(metin)
  const ozet = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', veri))
  return Array.from(ozet, x => x.toString(16).padStart(2, '0')).join('')
}

// Ham hata metni kullanıcıya dökülmez; bilinmeyen hata yedek Türkçe cümleyle gösterilir.
const hataMetni = (e: unknown, yedek: string) => {
  const t = errText(e)
  return t.startsWith('Bir sorun çıktı:') ? yedek : t
}

type Yukleme = { anahtar: string; html?: string; hata?: string }
type Gonderim = { tur: 'bos' } | { tur: 'gonderiliyor' } | { tur: 'tamam' } | { tur: 'hata'; mesaj: string }

export function Workbook({ grade, loadHtml, studentId, assignmentId, preview, onCancel, onSubmit }: WorkbookProps) {
  // Ebeveyn her çizimde yeni işlev verse de defter yeniden okunmaz, iframe yeniden kurulmaz.
  const geriCagri = useRef({ loadHtml, onCancel, onSubmit })
  useEffect(() => { geriCagri.current = { loadHtml, onCancel, onSubmit } })

  const iframeRef = useRef<HTMLIFrameElement>(null)
  const sozRef = useRef<{ anahtar: string; soz: Promise<string> } | null>(null)
  const [deneme, setDeneme] = useState(0)
  const yuklemeAnahtari = `${grade}|${studentId}|${assignmentId}|${deneme}`
  const [yukleme, setYukleme] = useState<Yukleme | null>(null)
  const [gonderim, setGonderim] = useState<Gonderim>({ tur: 'bos' })
  const [taslakNotu, setTaslakNotu] = useState('')
  const gonderiliyorRef = useRef(false)
  const bittiRef = useRef(false)

  useEffect(() => {
    let iptal = false
    if (sozRef.current?.anahtar !== yuklemeAnahtari) {
      sozRef.current = {
        anahtar: yuklemeAnahtari,
        soz: (async () => {
          let html: string
          try { html = await geriCagri.current.loadHtml() } catch (e) { throw new Error(hataMetni(e, 'Defter açılamadı. İnternetini kontrol edip tekrar dene.')) }
          if (typeof html !== 'string' || !html) throw new Error('Defter boş geldi.')
          let ozet: string
          try { ozet = await sha256Hex(html) } catch { throw new Error('Defter doğrulanamadı. Güvenli bağlantıyla (https) aç.') }
          if (ozet !== htmlHashes[grade]) throw new Error('Defter doğrulanamadı.')
          return html
        })(),
      }
    }
    sozRef.current.soz.then(
      html => { if (!iptal) setYukleme({ anahtar: yuklemeAnahtari, html }) },
      (e: unknown) => {
        if (!iptal) setYukleme({ anahtar: yuklemeAnahtari, hata: hataMetni(e, 'Defter açılamadı.') })
      },
    )
    return () => { iptal = true }
  }, [yuklemeAnahtari, grade])

  const guncel = yukleme?.anahtar === yuklemeAnahtari ? yukleme : null
  const html = guncel?.html

  // Sayfanın arkası kaymasın.
  useEffect(() => {
    const kok = document.documentElement
    const onceki = kok.style.overflow
    kok.style.overflow = 'hidden'
    return () => { kok.style.overflow = onceki }
  }, [])

  const yolla = useCallback((m: Record<string, unknown>) => {
    // Kum havuzlu iframe'in kökeni "null" olduğundan hedef '*'; alıcı yine kaynak denetler.
    iframeRef.current?.contentWindow?.postMessage({ ...m, kaynak: 'odev-rotasi' }, '*')
  }, [])

  const taslakOku = useCallback((): Taslak | null => {
    const anahtar = taslakAnahtari(grade, studentId, assignmentId)
    if (preview) return onizlemeBellegi.get(anahtar) ?? null
    try {
      const metin = localStorage.getItem(anahtar)
      if (!metin) return null
      const k = JSON.parse(metin) as KayitliTaslak
      if (k?.surum !== SURUM || k.hash !== htmlHashes[grade] || !taslakGecerli(k.durum, grade)) return null
      return k.durum
    } catch { return null }
  }, [grade, studentId, assignmentId, preview])

  const taslakYaz = useCallback((durum: Taslak) => {
    const anahtar = taslakAnahtari(grade, studentId, assignmentId)
    if (preview) { onizlemeBellegi.set(anahtar, durum); return }
    try {
      const k: KayitliTaslak = { surum: SURUM, hash: htmlHashes[grade], durum }
      localStorage.setItem(anahtar, JSON.stringify(k))
      setTaslakNotu('Yanıtların bu cihazda saklanıyor.')
    } catch {
      setTaslakNotu('Yanıtlar bu cihaza kaydedilemedi.')
    }
  }, [grade, studentId, assignmentId, preview])

  const taslakSil = useCallback(() => {
    const anahtar = taslakAnahtari(grade, studentId, assignmentId)
    onizlemeBellegi.delete(anahtar)
    if (preview) return
    try { localStorage.removeItem(anahtar) } catch { /* yok say */ }
  }, [grade, studentId, assignmentId, preview])

  const gonder = useCallback(async (yanitlar: WorkbookAnswers) => {
    if (gonderiliyorRef.current || bittiRef.current) return
    gonderiliyorRef.current = true
    setGonderim({ tur: 'gonderiliyor' })
    try {
      await geriCagri.current.onSubmit(yanitlar)
      bittiRef.current = true
      taslakSil()
      setGonderim({ tur: 'tamam' })
      yolla({ tur: 'gonderim', sonuc: 'tamam' })
    } catch (e) {
      const mesaj = hataMetni(e, 'Gönderilemedi. Birazdan tekrar dene.')
      // Tekrar gönderim yalnız iframe'den, güncel yanıtlarla yapılır.
      setGonderim({ tur: 'hata', mesaj })
      yolla({ tur: 'gonderim', sonuc: 'hata', mesaj: 'Gönderilemedi.' })
    } finally {
      gonderiliyorRef.current = false
    }
  }, [taslakSil, yolla])

  useEffect(() => {
    if (!html) return
    const dinle = (e: MessageEvent) => {
      const pencere = iframeRef.current?.contentWindow
      if (!pencere || e.source !== pencere) return
      const m = e.data as Record<string, unknown> | null
      if (!m || typeof m !== 'object' || m.kaynak !== 'odev-defter') return
      if (m.tur === 'hazir') {
        const ids = kimlikler(grade)
        const gelen = m.sorular
        if (m.surum !== SURUM || !Array.isArray(gelen) || gelen.length !== ids.length || gelen.some((x, i) => x !== ids[i])) {
          setYukleme({ anahtar: yuklemeAnahtari, hata: 'Defter sürümü bu ödevle uyuşmuyor.' })
          return
        }
        yolla({ tur: 'baslat', taslak: taslakOku(), onizleme: preview })
      } else if (m.tur === 'taslak') {
        if (!bittiRef.current && taslakGecerli(m.durum, grade)) taslakYaz(m.durum)
      } else if (m.tur === 'gonder') {
        if (gonderiliyorRef.current || bittiRef.current) return
        const yanitlar = yanitlariDogrula(m.yanitlar, grade)
        if (!yanitlar) {
          setGonderim({ tur: 'hata', mesaj: 'Yanıtlar eksik ya da okunamadı.' })
          yolla({ tur: 'gonderim', sonuc: 'hata', mesaj: 'Yanıtların okunamadı.' })
          return
        }
        void gonder(yanitlar)
      }
    }
    window.addEventListener('message', dinle)
    return () => window.removeEventListener('message', dinle)
  }, [html, grade, yuklemeAnahtari, yolla, taslakOku, taslakYaz, gonder, preview])

  const cik = () => geriCagri.current.onCancel()
  const hataYukleme = guncel?.hata

  return (
    <div style={s.kap} role="dialog" aria-modal="true" aria-label={`${grade}. sınıf ödev defteri`}>
      <div style={{ ...s.bar, ...(preview ? s.barOnizleme : null) }}>
        <button type="button" style={{ ...s.cikis, ...(gonderim.tur === 'gonderiliyor' ? s.cikisPasif : null) }} onClick={cik} disabled={gonderim.tur === 'gonderiliyor'}>
          ← {preview ? 'Önizlemeden çık' : 'Ana sayfaya dön'}
        </button>
        <div style={s.baslik}>
          <strong>{grade}. sınıf ödev defteri</strong>
          {preview && <span style={s.rozet}>Öğretmen önizlemesi · yanıtlar kaydedilmez</span>}
        </div>
        <div style={s.durum} role="status" aria-live="polite">
          {gonderim.tur === 'gonderiliyor' && (preview ? 'Sonuç hazırlanıyor…' : 'Gönderiliyor…')}
          {gonderim.tur === 'tamam' && (preview ? 'Deneme bitti.' : 'Gönderildi.')}
          {gonderim.tur === 'hata' && <span style={s.hata}>{gonderim.mesaj}</span>}
          {gonderim.tur === 'bos' && !preview && taslakNotu}
        </div>
      </div>
      <div style={s.alan}>
        {html ? (
          <iframe
            ref={iframeRef}
            title={`${grade}. sınıf ödev defteri`}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={html}
            style={s.iframe}
          />
        ) : hataYukleme ? (
          <div style={s.bilgi}>
            <p>{hataYukleme}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" style={s.tekrar} onClick={() => setDeneme(n => n + 1)}>Tekrar dene</button>
              <button type="button" style={s.cikis} onClick={cik}>Ana sayfaya dön</button>
            </div>
          </div>
        ) : (
          <div style={s.bilgi}><p>Defter açılıyor…</p></div>
        )}
      </div>
    </div>
  )
}

const s: Record<string, CSSProperties> = {
  kap: { position: 'fixed', inset: 0, zIndex: 2147483000, display: 'flex', flexDirection: 'column', background: '#fbf9f3' },
  bar: {
    flex: '0 0 auto', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 14px', padding: '8px 12px',
    background: '#143e44', color: '#fff', fontFamily: 'Nunito, system-ui, sans-serif', fontSize: 15,
    paddingTop: 'max(8px, env(safe-area-inset-top))',
  },
  barOnizleme: { background: '#5a3a8a' },
  cikis: {
    font: 'inherit', fontWeight: 800, fontSize: 15, minHeight: 40, padding: '6px 14px', borderRadius: 10,
    border: '2px solid #fff', background: '#fff', color: '#143e44', cursor: 'pointer',
  },
  cikisPasif: { opacity: 0.5, cursor: 'not-allowed' },
  baslik: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  rozet: { background: '#f3d36b', color: '#3a2a00', borderRadius: 999, padding: '2px 10px', fontWeight: 800, fontSize: 13 },
  durum: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 14 },
  hata: { color: '#ffd2cc' },
  tekrar: {
    font: 'inherit', fontWeight: 800, fontSize: 14, minHeight: 36, padding: '4px 12px', borderRadius: 10,
    border: '2px solid #efae58', background: '#efae58', color: '#2b1a00', cursor: 'pointer',
  },
  alan: { flex: '1 1 auto', position: 'relative', minHeight: 0 },
  iframe: { position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, display: 'block', background: '#fbf9f3' },
  bilgi: { padding: 32, textAlign: 'center', fontFamily: 'Nunito, system-ui, sans-serif', fontSize: 18, color: '#143e44' },
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { errText, type DraftAnswers, type Equipped, type Gender } from '../data/types'
import { Avatar, peekMetrics, skinColor, type Look } from '../avatar/Avatar'
import { Icon } from '../ui/Icon'
import { useProgress } from '../student/useProgress'
import { htmlHashes } from './hashes'
import { uyarla } from './uyarla'
import './Workbook.css'

export type WorkbookAnswers = Record<string, number | string>

export interface WorkbookAvatar { animal: string; equipped: Equipped; seed: string; gender?: Gender | null }

export interface WorkbookProps {
  grade: 3 | 4
  loadHtml: () => Promise<string>
  studentId: string
  assignmentId: string
  preview: boolean
  isolatedPreview?: boolean
  onCancel: () => void
  onSubmit: (answers: WorkbookAnswers) => Promise<void>
  /** Öğrenci oturum anahtarı; önizlemede null (hiç istek atılmaz). */
  token?: string | null
  /** Öğrencinin adı ve gerçek avatarı; verilmezse örnek avatar. */
  name?: string
  avatar?: WorkbookAvatar
}

const SURUM = 'aralik18-v1'
const ACIK_EN_UZUN = 1200
const ORNEK_AVATAR: WorkbookAvatar = { animal: 'fox', equipped: {}, seed: 'ornek-ogrenci', gender: null }

// Yalnız soru kimlikleri (soru metni ve anahtar repoda tutulmaz). HTML sırasıyla.
const BOLUMLER: Record<3 | 4, [string, number][]> = {
  3: [['M', 18], ['K', 12], ['T', 11], ['Z', 11], ['F', 8], ['P', 10]],
  4: [['M', 24], ['C', 13], ['T', 11], ['D', 11], ['F', 8], ['Y', 10]],
}
const kimlikler = (g: 3 | 4) =>
  BOLUMLER[g].flatMap(([harf, n]) => Array.from({ length: n }, (_, i) => `${g}${harf}${i + 1}`))

type Taslak = Record<string, (boolean | string)[]>
interface KayitliTaslak { surum: string; hash: string; durum: Taslak }
interface Konu { ders: string; baslik: string; ids: string[] }

// Öğretmen önizlemesi yalnız bu sekmenin belleğinde tutulur, hiçbir yere yazılmaz.
const yeniBellek = () => ({ onizlemeBellegi: new Map<string, Taslak>(), onizlemeHazirlik: new Set<string>() })
const sekmeBellegi = yeniBellek()

const taslakAnahtari = (g: 3 | 4, ogrenci: string, odev: string) =>
  `odev-rotasi:defter-taslak:${SURUM}:${g}:${ogrenci}:${odev}`
const hazirlikAnahtari = (ogrenci: string, odev: string) => `odev-rotasi:defter-hazirlik:${ogrenci}:${odev}`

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

// İlerleme haritası: bilinmeyen kimlik ve geçersiz değer atılır. Tam yanıt: sayı ya da metin; yarım: {partial}.
function haritaSuz(v: unknown, g: 3 | 4): DraftAnswers | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const izinli = new Set(kimlikler(g))
  const o: DraftAnswers = {}
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (!izinli.has(k)) continue
    if (typeof x === 'number') { if (Number.isInteger(x) && x >= 0 && x <= 9) o[k] = x }
    else if (typeof x === 'string') { if (x.trim() && x.length <= ACIK_EN_UZUN) o[k] = x }
    else if (x && typeof x === 'object' && !Array.isArray(x)) {
      const p = (x as { partial?: unknown }).partial
      if (typeof p === 'string' && p.trim() && p.length <= ACIK_EN_UZUN) o[k] = { partial: p }
    }
  }
  return o
}
const tamMi = (x: DraftAnswers[string] | undefined) => typeof x === 'number' || typeof x === 'string'

function konulariSuz(v: unknown, g: 3 | 4): Konu[] | null {
  if (!Array.isArray(v) || v.length > 20) return null
  const izinli = kimlikler(g)
  const ayar = new Set(izinli)
  const gorulen = new Set<string>()
  const konular: Konu[] = []
  for (const k of v) {
    if (!k || typeof k !== 'object') return null
    const { ders, baslik, ids } = k as Record<string, unknown>
    if (typeof ders !== 'string' || typeof baslik !== 'string' || !Array.isArray(ids)) return null
    const temiz = ids.filter((x): x is string => typeof x === 'string' && ayar.has(x) && !gorulen.has(x))
    temiz.forEach(x => gorulen.add(x))
    if (temiz.length) konular.push({ ders: ders.slice(0, 60), baslik: baslik.slice(0, 90), ids: temiz })
  }
  return gorulen.size === izinli.length ? konular : null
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

const SENKRON: Record<string, string> = {
  saving: 'Kaydediliyor…', saved: 'Kaydedildi',
  retry: 'Kaydedilemedi, tekrar denenecek', offline: 'İnternet yok, gelince kaydedilecek',
  error: 'Kaydedilemedi (yanıtların bu cihazda duruyor)',
}

type Yukleme = { anahtar: string; html?: string; hata?: string }
type Gonderim = { tur: 'bos' } | { tur: 'gonderiliyor' } | { tur: 'tamam' } | { tur: 'hata'; mesaj: string }

function useKucukEkran() {
  const [kucuk, setKucuk] = useState(() => typeof window !== 'undefined' && window.innerWidth < 420)
  useEffect(() => {
    const f = () => setKucuk(window.innerWidth < 420)
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  return kucuk
}

export function Workbook({ grade, loadHtml, studentId, assignmentId, preview, isolatedPreview, onCancel, onSubmit, token = null, name, avatar }: WorkbookProps) {
  // Ödev satırından başlatılan deneme kapanınca taslağı ve hazırlık bilgisi de silinir.
  const [{ onizlemeBellegi, onizlemeHazirlik }] = useState(() => isolatedPreview ? yeniBellek() : sekmeBellegi)
  // Ebeveyn her çizimde yeni işlev verse de defter yeniden okunmaz, iframe yeniden kurulmaz.
  const geriCagri = useRef({ loadHtml, onCancel, onSubmit })
  useEffect(() => { geriCagri.current = { loadHtml, onCancel, onSubmit } })

  const iframeRef = useRef<HTMLIFrameElement>(null)
  const kaydirRef = useRef<HTMLDivElement>(null)
  const sozRef = useRef<{ anahtar: string; soz: Promise<string> } | null>(null)
  const [deneme, setDeneme] = useState(0)
  const yuklemeAnahtari = `${grade}|${studentId}|${assignmentId}|${deneme}`
  const [yukleme, setYukleme] = useState<Yukleme | null>(null)
  const [gonderim, setGonderim] = useState<Gonderim>({ tur: 'bos' })
  const [taslakNotu, setTaslakNotu] = useState('')
  const gonderiliyorRef = useRef(false)
  const bittiRef = useRef(false)

  // Tek soru arayüzü durumu
  const tumIds = useMemo(() => kimlikler(grade), [grade])
  const [konular, setKonular] = useState<Konu[] | null>(null)
  const [harita, setHarita] = useState<DraftAnswers>({})
  const [cur, setCur] = useState(0)
  const [asama, setAsama] = useState<'defter' | 'ozet'>('defter')
  const [boy, setBoy] = useState(0)
  const [baslamis, setBaslamis] = useState(false)
  const [hazirlik, setHazirlik] = useState(false)
  const [liste, setListe] = useState(false)
  const [not, setNot] = useState('')
  const [look, setLook] = useState<Look | undefined>(undefined)
  const [nod, setNod] = useState(0)
  const curRef = useRef(0)
  const ilkRef = useRef(false)

  const sira = useMemo(() => (konular ? konular.flatMap(k => k.ids) : tumIds), [konular, tumIds])
  const siraRef = useRef(sira)
  useEffect(() => { siraRef.current = sira }, [sira])

  const progress = useProgress(preview ? null : token, assignmentId, studentId)
  const { update: ilerlemeGuncelle, flush: ilerlemeFlush } = progress

  const ben = avatar ?? ORNEK_AVATAR
  const ad = name?.trim() || (preview ? 'Deneme öğrencisi' : '')
  const kucuk = useKucukEkran()
  const PEEK = kucuk ? 124 : 164
  const pk = peekMetrics(PEEK)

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
          // Özgün HTML doğrulandıktan sonra, yalnız bellekte tek soru köprüsü eklenir.
          return uyarla(html)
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

  const git = useCallback((i: number) => {
    const ids = siraRef.current
    const k = Math.max(0, Math.min(ids.length - 1, i))
    curRef.current = k
    setCur(k); setNot(''); setLook(undefined); setListe(false)
    yolla({ tur: 'goster', id: ids[k] })
    kaydirRef.current?.scrollTo({ top: 0 })
  }, [yolla])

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
  }, [grade, studentId, assignmentId, preview, onizlemeBellegi])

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
  }, [grade, studentId, assignmentId, preview, onizlemeBellegi])

  const taslakSil = useCallback(() => {
    const anahtar = taslakAnahtari(grade, studentId, assignmentId)
    onizlemeBellegi.delete(anahtar)
    if (preview) return
    try { localStorage.removeItem(anahtar) } catch { /* yok say */ }
  }, [grade, studentId, assignmentId, preview, onizlemeBellegi])

  const hazirlikGoruldu = useCallback((): boolean => {
    if (preview) return onizlemeHazirlik.has(studentId + assignmentId)
    try { return localStorage.getItem(hazirlikAnahtari(studentId, assignmentId)) === '1' } catch { return false }
  }, [preview, studentId, assignmentId, onizlemeHazirlik])
  const hazirlikKapat = () => {
    if (preview) onizlemeHazirlik.add(studentId + assignmentId)
    else { try { localStorage.setItem(hazirlikAnahtari(studentId, assignmentId), '1') } catch { /* yok say */ } }
    setHazirlik(false)
  }

  const gonder = useCallback(async (yanitlar: WorkbookAnswers) => {
    if (gonderiliyorRef.current || bittiRef.current) return
    gonderiliyorRef.current = true
    ilerlemeFlush()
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
  }, [taslakSil, yolla, ilerlemeFlush])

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
      } else if (m.tur === 'yapi') {
        const k = konulariSuz(m.konular, grade)
        if (k) { siraRef.current = k.flatMap(x => x.ids); setKonular(k) }
      } else if (m.tur === 'boy') {
        if (typeof m.h === 'number' && Number.isFinite(m.h) && m.h > 20 && m.h < 20000) setBoy(Math.ceil(m.h))
      } else if (m.tur === 'bak') {
        if (typeof m.x === 'number' && typeof m.y === 'number') {
          setLook({ x: Math.max(-1, Math.min(1, m.x)), y: 0.5 + Math.max(0, Math.min(1, m.y)) * 0.5 })
          setNod(v => v + 1)
        }
      } else if (m.tur === 'asama') {
        if (m.ad === 'ozet' || m.ad === 'defter') {
          setAsama(m.ad); setNot(''); setListe(false)
          kaydirRef.current?.scrollTo({ top: 0 })
          if (m.ad === 'defter') yolla({ tur: 'goster', id: siraRef.current[curRef.current] })
        }
      } else if (m.tur === 'eksik') {
        if (typeof m.id === 'string') {
          const i = siraRef.current.indexOf(m.id)
          if (i >= 0) { git(i); setNot('Bu soru boş kaldı. Önce onu yanıtla.') }
        }
      } else if (m.tur === 'ilerleme') {
        const h = haritaSuz(m.harita, grade)
        if (!h || bittiRef.current) return
        setHarita(h)
        ilerlemeGuncelle(h)
        if (m.ilk === true && !ilkRef.current) {
          ilkRef.current = true
          const ids = siraRef.current
          const ilkBos = ids.findIndex(id => !tamMi(h[id]))
          setBaslamis(true)
          if (Object.keys(h).length === 0 && !hazirlikGoruldu()) setHazirlik(true)
          git(ilkBos >= 0 ? ilkBos : ids.length - 1)
        }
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
  }, [html, grade, yuklemeAnahtari, yolla, git, taslakOku, taslakYaz, gonder, preview, ilerlemeGuncelle, hazirlikGoruldu])

  // Yeni defter yüklemesi (yeniden dene) tek soru durumunu sıfırlar.
  const yenidenDene = () => {
    ilkRef.current = false; curRef.current = 0
    setBaslamis(false); setCur(0); setAsama('defter'); setBoy(0); setKonular(null); setHarita({}); setNot('')
    setDeneme(n => n + 1)
  }

  const cik = () => { ilerlemeFlush(); geriCagri.current.onCancel() }
  const hataYukleme = guncel?.hata
  const gonderiyor = gonderim.tur === 'gonderiliyor'

  const cevaplanan = sira.filter(id => tamMi(harita[id])).length
  const toplam = sira.length
  const konuIdx = konular ? Math.max(0, konular.findIndex(k => k.ids.includes(sira[cur]))) : -1
  const konu = konular && konuIdx >= 0 ? konular[konuIdx] : null
  const konuSirasi = konu ? konu.ids.indexOf(sira[cur]) + 1 : 0
  const sonSoru = cur >= toplam - 1
  const durumYazisi = gonderim.tur === 'gonderiliyor' ? (preview ? 'Sonuç hazırlanıyor…' : 'Gönderiliyor…')
    : gonderim.tur === 'tamam' ? (preview ? 'Deneme bitti.' : 'Gönderildi.')
    : !preview && SENKRON[progress.status] ? SENKRON[progress.status]
    : !preview ? taslakNotu : ''
  const durumTonu = gonderim.tur === 'hata' || progress.status === 'error' || progress.status === 'retry' || progress.status === 'offline' ? ' uyari' : ''
  const el = skinColor(ben.equipped, ben.seed, ben.gender)

  return (
    <div className={'wb' + (preview ? ' wb-onizleme' : '')} role="dialog" aria-modal="true" aria-label={`${grade}. sınıf ödev defteri`}>
      <header className="wb-bar">
        <button type="button" className="wb-icon" onClick={cik} disabled={gonderiyor} aria-label={preview ? 'Önizlemeden çık' : 'Ana sayfaya dön'}>
          <Icon name="back" size={22} />
        </button>
        <div className="wb-kim">
          <strong>{ad || `${grade}. sınıf defteri`}</strong>
          <span>{preview ? 'Öğretmen önizlemesi · yanıtlar kaydedilmez' : `${grade}. sınıf ödev defteri`}</span>
        </div>
        <div className={'wb-durum' + durumTonu} role="status" aria-live="polite">
          {gonderim.tur === 'hata' ? gonderim.mesaj : durumYazisi}
        </div>
      </header>
      {baslamis && !hataYukleme && (
        <div className="wb-ilerleme" aria-label={`${cevaplanan} / ${toplam} soru yanıtlandı`}>
          <div className="wb-cizgi"><i style={{ width: `${toplam ? (cevaplanan / toplam) * 100 : 0}%` }} /></div>
          <span>{asama === 'ozet' ? 'Son kontrol' : `Soru ${cur + 1} / ${toplam}`} · {cevaplanan} yanıtlı</span>
        </div>
      )}

      <div className="wb-kaydir" ref={kaydirRef}>
        {html ? (
          <div className="wb-sahne">
            <div className="wb-peek" style={{ marginTop: pk.room + 10 }}>
              <div className="wb-peeker" key={asama === 'ozet' ? 'ozet' : 'p' + cur} style={{ top: -pk.offset }}>
                <div className={'peek-nod' + (nod ? ' n' + (nod % 2) : '')}>
                  <Avatar animal={ben.animal} equipped={{ ...ben.equipped, bg: undefined }} size={PEEK} seed={ben.seed}
                    gender={ben.gender} frame={false} look={look} mood={asama === 'ozet' || gonderim.tur === 'tamam' ? 'happy' : 'idle'} />
                </div>
              </div>
              <span className="paw l wb-pati" style={{ background: el }} />
              <span className="paw r wb-pati" style={{ background: el }} />
              <section className="wb-kart">
                {asama === 'defter' && konu && (
                  <p className="wb-konu">{konu.ders && <b>{konu.ders}</b>}{konu.baslik ? ` ${konu.baslik}` : ''} · {konuSirasi}/{konu.ids.length}</p>
                )}
                {not && !tamMi(harita[sira[cur]]) && <p className="wb-not" role="status">{not}</p>}
                <iframe
                  ref={iframeRef}
                  className="wb-iframe"
                  title={`${grade}. sınıf ödev defteri`}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  srcDoc={html}
                  style={{ height: boy || 260 }}
                />
                {!baslamis && <p className="wb-aciliyor">Soru hazırlanıyor…</p>}
              </section>
            </div>
          </div>
        ) : hataYukleme ? (
          <div className="wb-bilgi">
            <p>{hataYukleme}</p>
            <div className="wb-satir">
              <button type="button" className="wb-btn ana" onClick={yenidenDene}>Tekrar dene</button>
              <button type="button" className="wb-btn" onClick={cik}>{isolatedPreview ? 'Ödevlere dön' : 'Ana sayfaya dön'}</button>
            </div>
          </div>
        ) : (
          <div className="wb-bilgi"><p>Defter açılıyor…</p></div>
        )}
      </div>

      {html && baslamis && (
        <footer className="wb-alt">
          {asama === 'defter' ? <>
            <button type="button" className="wb-btn" onClick={() => git(cur - 1)} disabled={cur <= 0 || gonderiyor} aria-label="Önceki soru">
              <Icon name="back" size={22} /><span className="wb-yazi">Önceki</span>
            </button>
            <button type="button" className="wb-btn orta" onClick={() => setListe(true)} disabled={gonderiyor} aria-label="Sorulara git">
              <span className="wb-izgara" aria-hidden="true"><i /><i /><i /><i /></span>Sorular
            </button>
            {sonSoru
              ? <button type="button" className="wb-btn ana" onClick={() => yolla({ tur: 'bitir' })} disabled={gonderiyor}>
                  <Icon name="flag" size={22} />Bitir
                </button>
              : <button type="button" className="wb-btn ana" onClick={() => git(cur + 1)} disabled={gonderiyor} aria-label="Sonraki soru">
                  <span className="wb-yazi">Sonraki</span><Icon name="next" size={22} />
                </button>}
          </> : (
            <button type="button" className="wb-btn" onClick={() => yolla({ tur: 'deftereDon' })} disabled={gonderiyor}>
              <Icon name="back" size={22} />Sorulara dön
            </button>
          )}
        </footer>
      )}

      {liste && konular && (
        <div className="wb-ortu" onClick={() => setListe(false)}>
          <div className="wb-sayfa" role="dialog" aria-modal="true" aria-label="Sorulara git" onClick={e => e.stopPropagation()}>
            <div className="wb-sayfa-ust">
              <strong>Sorulara git</strong>
              <button type="button" className="wb-icon koyu" onClick={() => setListe(false)} aria-label="Kapat"><Icon name="x" size={20} /></button>
            </div>
            {konular.map(k => (
              <div key={k.ids[0]} className="wb-grup">
                <p>{k.ders && <b>{k.ders}</b>}{k.baslik ? ` ${k.baslik}` : ''}</p>
                <div className="wb-numaralar">
                  {k.ids.map((id, n) => {
                    const i = sira.indexOf(id)
                    return (
                      <button key={id} type="button" className={(i === cur ? 'cur ' : '') + (tamMi(harita[id]) ? 'tam' : '')}
                        onClick={() => git(i)} aria-label={`${n + 1}. soru${tamMi(harita[id]) ? ', yanıtlandı' : ''}`}>{n + 1}</button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {hazirlik && (
        <div className="wb-ortu merkez">
          <div className="wb-hazir" role="dialog" aria-modal="true" aria-label="Başlamadan önce">
            <p className="wb-hazir-ust">Başlamadan önce</p>
            <ul>
              <li><span aria-hidden="true">✏️</span>Kalemini ve defterini hazırla.</li>
              <li><span aria-hidden="true">📝</span>Bu çalışmaya not verilmeyecek.</li>
              <li><span aria-hidden="true">💡</span>Kopya çekmeden kendi başına çözmeyi dene.</li>
            </ul>
            <button type="button" className="wb-btn ana" onClick={hazirlikKapat} autoFocus>Hazırım</button>
          </div>
        </div>
      )}
    </div>
  )
}

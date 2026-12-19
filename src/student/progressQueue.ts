// Taslak cevapları sunucuya yollayan seri kuyruk. React'ten ve api'den bağımsız (testte sahte send verilir).
// Fikir: kuyrukta "yollanacak yama" tutulmaz; her seferinde son cevap haritası ile sunucuya
// ulaştığı kesin bilinen harita (synced) karşılaştırılır. Böylece hata, silme ya da uçuştaki
// istek sırayı bozamaz; eski bir değer asla yeniden yollanmaz.
export type Value = number | string | { partial: string }
export type Answers = Record<string, Value>
export type Patch = Record<string, Value | null>
export type SyncState = 'idle' | 'saving' | 'saved' | 'retry' | 'offline' | 'error'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (id: unknown) => void }

export const DEBOUNCE_MS = 400
export const RETRY_MS = [1000, 2000, 5000, 10000, 20000, 30000]
export const MAX_FAILURES = 8
// Sunucunun "artık yazma" dediği kodlar: bir daha denemenin anlamı yok.
const TERMINAL = ['ZATEN_GONDERILDI', 'SET_KAPALI', 'OTURUM_YOK', 'YETKISIZ']

// Kısa, geri döndürülemez parmak izi (cyrb53). Güvenlik için değil, "aynı mı?" sorusu için.
export function hash53(s: string, seed = 0): string {
  let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

export function classify(e: unknown): 'terminal' | 'permanent' | 'transient' {
  const m = e instanceof Error ? e.message : String(e)
  if (TERMINAL.some((c) => m.includes(c))) return 'terminal'
  const status = (e as { status?: unknown } | null)?.status
  if (typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 425 && status !== 429) return 'permanent'
  // Veritabanı fonksiyonu/şema önbelleği yok: tekrar denemekle gelmez.
  if (/schema cache|Could not find the function|PGRST20\d/i.test(m)) return 'permanent'
  // Sunucu iş kuralı kodu (CEVAP_GECERSIZ gibi) tekrar denemekle düzelmez.
  if (/\b[A-Z]{3,}_[A-Z_]+\b/.test(m)) return 'permanent'
  return 'transient'
}

const ser = (v: Value) => JSON.stringify(v)
const DEL = '\u0000sil' // ser() hiçbir zaman bunu üretmez
const isInvalidAnswer = (e: unknown) => (e instanceof Error ? e.message : String(e)).includes('CEVAP_GECERSIZ')
function clean(a: Answers): Map<string, string> {
  const m = new Map<string, string>()
  for (const k of Object.keys(a)) if (a[k] !== undefined && a[k] !== null) m.set(k, ser(a[k]))
  return m
}
const digest = (m: Map<string, string>, salt: string) =>
  hash53(JSON.stringify([...m.entries()].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))), salt.length)

export type QueueOptions = {
  send: (patch: Patch) => Promise<void>
  // Eşitlenmiş durumun içeriksiz izi: yalnız soru kimlikleri + özet. Token ve cevap yazılmaz.
  storage?: Store | null
  storeKey: string
  salt?: string
  timers?: Timers
  isOnline?: () => boolean
  onChange?: () => void
}

export function createProgressQueue(o: QueueOptions) {
  const timers: Timers = o.timers ?? { set: (f, ms) => setTimeout(f, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) }
  const online = o.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false)
  const salt = o.salt ?? ''
  // Yüklenmekte olan bir defter henüz cevap haritası bildirmemiştir.
  // Bu sırada sayfadan ayrılmak bütün cevapları sildiği anlamına gelmez.
  let receivedSnapshot = false
  let desired = new Map<string, string>()
  // null değer: sunucuda olduğu biliniyor ama değeri bilinmiyor (yarım kalmış kayıttan sonra).
  let synced: Map<string, string | null> | null = null
  let inflight = false
  let timer: unknown = null
  let failures = 0
  let dead = false
  let sentOnce = false
  let state: SyncState = 'idle'
  // Sunucunun geçersiz saydığı anahtar → o anki imza (değer ya da silme). Değer değişene dek yeniden yollanmaz.
  const invalid = new Map<string, string>()

  const set = (s: SyncState) => { if (s !== state) { state = s; o.onChange?.() } }

  function readMarker(): { h: string; k: string[] } | null {
    try {
      const m = JSON.parse(o.storage?.getItem(o.storeKey) ?? 'null')
      return m && typeof m.h === 'string' && Array.isArray(m.k) ? m : null
    } catch { return null }
  }
  // Sayfa istek sürerken kapanırsa onaylanmamış soru kimliklerini yeniden dene.
  // Burada yanıt, oturum veya onaylanmış özet tutulmaz.
  const pendingKey = o.storeKey + ':bekleyen'
  function rememberPending(keys: string[]) {
    try {
      if (keys.length) o.storage?.setItem(pendingKey, JSON.stringify(keys))
      else o.storage?.removeItem(pendingKey)
    } catch { /* Depolama kapalıyken bellek kuyruğu çalışır. */ }
  }
  function writeMarker() {
    if (!o.storage || !synced) return
    try {
      const known = new Map<string, string>()
      for (const [k, v] of synced) { if (v === null) return; known.set(k, v) }
      if (!known.size) o.storage.removeItem(o.storeKey)
      else o.storage.setItem(o.storeKey, JSON.stringify({ h: digest(known, salt), k: [...known.keys()] }))
    } catch { /* boş */ }
  }
  function clearMarker() { rememberPending([]); try { o.storage?.removeItem(o.storeKey) } catch { /* boş */ } }

  function init() {
    if (synced) return
    const m = readMarker()
    if (!m) synced = new Map()
    // Yerel taslak en son eşitlenenle aynıysa eski görüntüyü sunucuya geri basma (başka cihaz değiştirmiş olabilir).
    else if (m.h === digest(desired, salt)) synced = new Map(desired)
    // Fark varsa kaydedilemeyen düzenleme/silme vardır: yereli esas al, sunucudaki anahtarları sil/ez.
    else synced = new Map(m.k.map((k): [string, string | null] => [k, null]))
    try {
      const keys = JSON.parse(o.storage?.getItem(pendingKey) ?? '[]')
      if (Array.isArray(keys)) for (const k of keys) if (typeof k === 'string') synced.set(k, null)
    } catch { /* Eksik veya bozuk üst veriyi atla. */ }
  }
  function prune() {
    for (const [k, s] of invalid) if ((desired.get(k) ?? DEL) !== s) invalid.delete(k)
  }
  function diff(): Patch {
    const p: Patch = {}
    for (const [k, v] of desired) if (synced!.get(k) !== v && invalid.get(k) !== v) p[k] = JSON.parse(v)
    for (const k of synced!.keys()) if (!desired.has(k) && invalid.get(k) !== DEL) p[k] = null
    return p
  }
  const restState = (): SyncState => (invalid.size ? 'error' : sentOnce ? 'saved' : 'idle')
  function confirm(patch: Patch) {
    sentOnce = true
    for (const k of Object.keys(patch)) {
      if (patch[k] === null) synced!.delete(k)
      else synced!.set(k, ser(patch[k] as Value))
    }
    writeMarker()
  }
  // Ağ hatasında istek sunucuda işlenmiş olabilir: bu anahtarların sunucu değeri belirsiz (null) sayılır,
  // böylece yerelde eski değere dönülse bile güncel değer yeniden yollanır. İşaret yazılmaz.
  function uncertain(patch: Patch) { for (const k of Object.keys(patch)) synced!.set(k, null) }
  // Sunucu katı: tek geçersiz anahtar bütün yamayı reddeder. Yarılayarak geçersizi ayıkla, diğerlerini kaydet.
  async function deliver(patch: Patch): Promise<void> {
    try {
      await o.send(patch)
    } catch (e) {
      const keys = Object.keys(patch)
      if (!isInvalidAnswer(e)) { if (classify(e) === 'transient') uncertain(patch); throw e }
      if (keys.length === 1) { invalid.set(keys[0], patch[keys[0]] === null ? DEL : ser(patch[keys[0]] as Value)); return }
      const mid = keys.length >> 1
      const left: Patch = {}, right: Patch = {}
      keys.forEach((k, i) => { (i < mid ? left : right)[k] = patch[k] })
      await deliver(left); await deliver(right)
      return
    }
    confirm(patch)
  }
  const schedule = (ms: number) => {
    if (dead) return
    if (timer !== null) timers.clear(timer)
    timer = timers.set(() => { timer = null; void pump() }, ms)
  }

  async function pump() {
    if (dead || inflight || !receivedSnapshot) return
    if (timer !== null) { timers.clear(timer); timer = null }
    init(); prune()
    const patch = diff()
    if (!Object.keys(patch).length) { set(restState()); return }
    if (!online()) { set('offline'); return }
    rememberPending(Object.keys(patch))
    inflight = true; set('saving')
    try {
      await deliver(patch)
    } catch (e) {
      inflight = false
      const kind = classify(e)
      if (kind === 'terminal') { dead = true; clearMarker(); set('error'); return }
      if (kind === 'permanent') { set('error'); return } // yeni düzenlemede yeniden denenir
      failures++
      if (!online()) set('offline')
      else if (failures >= MAX_FAILURES) set('error')
      else { set('retry'); schedule(RETRY_MS[Math.min(failures - 1, RETRY_MS.length - 1)]) }
      return
    }
    rememberPending([])
    inflight = false; failures = 0
    // Uçuştayken gelen düzenlemeler varsa hemen sıradaki yama; yoksa bitti (geçersiz anahtar varsa 'error' kalır).
    prune()
    if (Object.keys(diff()).length) await pump()
    else set(restState())
  }

  return {
    // Cevapların TAMAMI. Aynıysa istek çıkmaz; ilk boş harita hiç istek çıkarmaz.
    update(a: Answers) {
      if (dead) return
      receivedSnapshot = true
      desired = clean(a)
      if (inflight) return
      prune()
      if (synced && !Object.keys(diff()).length) { if (timer !== null) { timers.clear(timer); timer = null } if (state !== 'idle' || invalid.size) set(restState()); return }
      schedule(DEBOUNCE_MS)
    },
    // Gizlenme / çıkış / elle: bekleme yok, hata sayacı sıfır.
    flush() { if (dead) return; failures = 0; return pump() },
    // Bağlantı geldi.
    resume() { if (dead) return; failures = 0; return pump() },
    state: () => state,
    // Kalıcı hatada, bekleyen zamanlayıcı/istek yokken kayıt defterinden bırakılabilir (token bellekte kalmasın).
    releasable: () => dead || ((state === 'error' || state === 'offline') && !inflight && timer === null),
    settled: () => dead || !receivedSnapshot || (!inflight && timer === null && synced !== null && !Object.keys(diff()).length),
  }
}
export type ProgressQueue = ReturnType<typeof createProgressQueue>

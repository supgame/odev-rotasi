import { QUICK_NOTES, isQuickNote } from '../data/messages'
import { ACTIVITY_PAGE_SIZE, type ActivityEvent, type ActivityFilter } from '../data/activity'

export type ChatMessage = {
  id: string; at: string; senderId: string; senderName: string; body: string | null
  state: 'ok' | 'pending' | 'rejected'; readAt: string | null; cursor?: string
}
export type ReceiptStatus = 'rejected' | 'pending' | 'read' | 'unread' | 'expired'
export type Conversation = {
  key: string; aId: string; bId: string; aName: string; bName: string; messages: ChatMessage[]; last: ChatMessage
}

const big = (s: string | undefined) => { const m = s?.match(/^(\d+)\//); return m ? BigInt(m[1]) : null }
const numeric = /^\d+$/
/** Aynı an: önce imleç zamanı (mikrosaniye olabilir), sonra sayısal id (9 < 10), sonra metin. */
export function byTime(a: { at: string; id: string; cursor?: string }, b: { at: string; id: string; cursor?: string }) {
  const t = Date.parse(a.at) - Date.parse(b.at)
  if (t) return t
  const ca = big(a.cursor), cb = big(b.cursor)
  if (ca !== null && cb !== null && ca !== cb) return ca < cb ? -1 : 1
  if (numeric.test(a.id) && numeric.test(b.id)) {
    const x = BigInt(a.id), y = BigInt(b.id)
    if (x !== y) return x < y ? -1 : 1
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function receiptStatus(m: ChatMessage): ReceiptStatus {
  if (m.state !== 'ok') return m.state
  if (m.body === null) return 'expired'
  return m.readAt ? 'read' : 'unread'
}

export const pairKey = (x: string, y: string) => x < y ? x + '|' + y : y + '|' + x
export const isChatEvent = (e: ActivityEvent) => e.kind === 'message_sent' && !!e.peer_id && e.peer_id !== e.student_id

export function messageBody(e: Pick<ActivityEvent, 'text' | 'note'>) {
  const body = e.text ?? (isQuickNote(e.note) ? QUICK_NOTES[e.note] : e.note)
  return body && body.trim() ? body : null
}

/** Olayları id'ye göre birleştirir (aynı metin/zaman farklı id'lerle korunur). */
export function mergeEvents(existing: ActivityEvent[], incoming: ActivityEvent[]) {
  const seen = new Set(existing.map(e => e.id))
  const added = incoming.filter(e => isChatEvent(e) && !seen.has(e.id) && seen.add(e.id))
  return added.length ? [...existing, ...added] : existing
}

export function buildConversations(events: ActivityEvent[]): Conversation[] {
  const map = new Map<string, Conversation>()
  for (const e of [...events].filter(isChatEvent).sort(byTime)) {
    const peerId = e.peer_id as string
    const key = pairKey(e.student_id, peerId)
    const [aId, bId] = e.student_id < peerId ? [e.student_id, peerId] : [peerId, e.student_id]
    const detail = e.detail
    const message: ChatMessage = {
      id: e.id, at: e.at, senderId: e.student_id, senderName: e.student_name || 'Öğrenci', body: messageBody(e),
      state: detail === 'pending' ? 'pending' : detail === 'rejected' ? 'rejected' : 'ok', readAt: e.read_at, cursor: e.cursor,
    }
    const names = { [e.student_id]: e.student_name || 'Öğrenci', [peerId]: e.peer_name || 'Öğrenci' }
    const found = map.get(key)
    if (found) { found.messages.push(message); found.last = message; found.aName = names[aId]; found.bName = names[bId] }
    else map.set(key, { key, aId, bId, aName: names[aId], bName: names[bId], messages: [message], last: message })
  }
  return [...map.values()].sort((x, y) => byTime(y.last, x.last))
}

/** Başarılı yenilemeden sonra seçim: çift hâlâ varsa aynı; yoksa masaüstünde ilk konuşma, telefonda liste (null). */
export function selectionAfterRefresh(selected: string | null, list: Conversation[], isWide: boolean) {
  if (selected && list.some(c => c.key === selected)) return selected
  return isWide ? list[0]?.key ?? null : null
}

const fold = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
export function searchConversations(list: Conversation[], query: string) {
  const q = fold(query.trim())
  if (!q) return list
  return list.filter(c => fold(`${c.aName} ${c.bName}`).includes(q) || c.messages.some(m => m.body && fold(m.body).includes(q)))
}

/** Çiftin eldeki en eski olayının imleci: "eski mesajlar" aynı sayfayı tekrar getirmesin. */
export function oldestCursor(events: ActivityEvent[], key: string) {
  const mine = events.filter(e => isChatEvent(e) && pairKey(e.student_id, e.peer_id as string) === key).sort(byTime)
  const o = mine[0]
  return o ? o.cursor ?? o.id : undefined
}

export type Load = 'idle' | 'loading' | 'error'
export type FeedState = {
  events: ActivityEvent[]; first: Load; refreshing: boolean; refreshError: boolean
  done: boolean; moreLoad: Load; generation: number; pairs: Record<string, { done: boolean; load: Load }>
}
type Fetcher = (f: ActivityFilter) => Promise<ActivityEvent[]>
const cursorOf = (e: ActivityEvent | undefined) => e ? e.cursor ?? e.id : undefined

/** Liste, Yenile ve çift geçmişi akışları. Geç/eski yanıtlar jetonla elenir. */
export function createFeed(fetchPage: Fetcher) {
  let state: FeedState = { events: [], first: 'loading', refreshing: false, refreshError: false, done: false, moreLoad: 'idle', generation: 0, pairs: {} }
  const subs = new Set<() => void>()
  let token = 0, firstTok = 0, moreTok = 0, running = true, loaded = false, cursor: string | undefined
  const pairTok = new Map<string, number>()
  const set = (patch: Partial<FeedState>) => { state = { ...state, ...patch }; subs.forEach(f => f()) }
  const fresh = (t: number, kind: 'first' | 'more') => running && t === (kind === 'first' ? firstTok : moreTok)

  return {
    get: () => state,
    subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn) } },
    start() { running = true },
    stop() { running = false; firstTok = ++token; moreTok = ++token; pairTok.clear() },
    async refresh(initial: boolean) {
      const mine = firstTok = ++token
      moreTok = ++token; pairTok.clear() // eski yanıtlar yeni sayfayı bozmasın
      // İptal olan çift yüklemesi 'loading' kalmasın (Yenile hatalanırsa pairs korunur).
      const settled = Object.fromEntries(Object.entries(state.pairs).map(([k, v]) => [k, v.load === 'loading' ? { ...v, load: 'idle' as const } : v]))
      if (initial) set({ first: 'loading', moreLoad: 'idle', pairs: settled }); else set({ refreshing: true, refreshError: false, moreLoad: 'idle', pairs: settled })
      try {
        const page = await fetchPage({ category: 'correspondence' })
        if (!fresh(mine, 'first')) return
        loaded = true; cursor = cursorOf(page.at(-1))
        set({ events: page.filter(isChatEvent), done: page.length < ACTIVITY_PAGE_SIZE, pairs: {}, moreLoad: 'idle', first: 'idle', refreshError: false, generation: state.generation + 1 })
      } catch {
        if (!fresh(mine, 'first')) return
        if (initial || !loaded) set({ first: 'error' }); else set({ refreshError: true })
      } finally {
        if (running && mine === firstTok) set({ refreshing: false })
      }
    },
    async more() {
      const gen = firstTok, mine = moreTok = ++token
      set({ moreLoad: 'loading' })
      try {
        const page = await fetchPage({ category: 'correspondence', before: cursor })
        if (!fresh(mine, 'more') || gen !== firstTok) return
        cursor = cursorOf(page.at(-1)) ?? cursor
        set({ events: mergeEvents(state.events, page), done: page.length < ACTIVITY_PAGE_SIZE, moreLoad: 'idle' })
      } catch {
        if (fresh(mine, 'more') && gen === firstTok) set({ moreLoad: 'error' })
      }
    },
    /** 'ok' eklendi, 'error' hata, 'stale' sonuç atıldı. */
    async pair(key: string, aId: string, bId: string): Promise<'ok' | 'error' | 'stale'> {
      if (state.refreshing || state.first === 'loading') return 'stale' // Yenile sürerken eski mesaj yükleme kilitli
      const mine = ++token
      pairTok.set(key, mine)
      set({ pairs: { ...state.pairs, [key]: { done: false, load: 'loading' } } })
      try {
        const page = await fetchPage({ studentId: aId, peerId: bId, category: 'correspondence', before: oldestCursor(state.events, key) })
        if (!running || pairTok.get(key) !== mine) return 'stale'
        set({
          events: mergeEvents(state.events, page.filter(e => e.peer_id && pairKey(e.student_id, e.peer_id) === key)),
          pairs: { ...state.pairs, [key]: { done: page.length < ACTIVITY_PAGE_SIZE, load: 'idle' } },
        })
        return 'ok'
      } catch {
        if (!running || pairTok.get(key) !== mine) return 'stale'
        set({ pairs: { ...state.pairs, [key]: { done: false, load: 'error' } } })
        return 'error'
      }
    },
  }
}

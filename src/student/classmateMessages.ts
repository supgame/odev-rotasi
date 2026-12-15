import { ERR, type ClassmateMessage } from '../data/types'
import { isQuickNote, QUICK_NOTES } from '../data/messages'

/** Hemen bakar, sonra yanıt geldikçe aralıkla yineler. Sekme gizliyken ve önceki istek sürerken istek atmaz. */
export function pollWhileVisible(load: () => Promise<void>, every: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let busy = false
  let stopped = false
  async function run() {
    if (stopped || busy || document.visibilityState !== 'visible') return
    clearTimeout(timer)
    busy = true
    try { await load() } catch { /* yükleyen kendi hatasını gösterir */ }
    busy = false
    if (!stopped) timer = setTimeout(run, every)
  }
  window.addEventListener('focus', run)
  document.addEventListener('visibilitychange', run)
  void run()
  return () => {
    stopped = true
    clearTimeout(timer)
    window.removeEventListener('focus', run)
    document.removeEventListener('visibilitychange', run)
  }
}

/** Sohbet kapanıp yeniden açılsa da bekleme, gönderim ve sorgu sırası paylaşılır. */
export class ChatState {
  #waitUntil = 0
  #waitMessageId: string | null = null
  #revision = 0
  #pending: Promise<void> | null = null

  get revision() { return this.#revision }
  get pending() { return this.#pending }

  syncWait(ms: number, messageId: string | null = null) {
    this.#waitMessageId = messageId
    this.#waitUntil = ms > 0 ? performance.now() + ms : 0
  }

  syncThreadWait(ms: number, messageId: string | null) {
    const previousDeadline = this.#waitUntil
    const sameMessage = messageId !== null && messageId === this.#waitMessageId
    this.syncWait(ms, messageId)
    // Ağ gecikmesi aynı mesaj için görülen bitişi ileri taşımamalı.
    if (sameMessage) this.#waitUntil = Math.min(previousDeadline, this.#waitUntil)
  }

  remainingWait() {
    return Math.max(0, this.#waitUntil - performance.now())
  }

  invalidate() {
    this.#revision++
  }

  send(deliver: () => Promise<void>) {
    this.invalidate()
    this.#pending = Promise.resolve().then(deliver).finally(() => { this.#pending = null })
    return this.#pending
  }
}

export function messageWaitError(error: unknown) {
  const wait = error instanceof Error ? Number(/^MESAJ_BEKLE:(\d+)$/.exec(error.message)?.[1]) : NaN
  return wait > 0 && wait <= 20_000 ? wait : null
}

export const isExpired = (e: unknown) => e instanceof Error && e.message === 'OTURUM_YOK'
export const isRefused = (e: unknown) => e instanceof Error && Object.hasOwn(ERR, e.message)
/** Bilinen kuralda kendi cümlesi, ağ hatasında sade bir cümle; teknik ayrıntı çocuğa gösterilmez. */
export const messageError = (e: unknown, fallback: string) => isRefused(e) ? ERR[(e as Error).message] : fallback

export const messageText = (m: ClassmateMessage) => m.text ?? (isQuickNote(m.note) ? QUICK_NOTES[m.note] : 'Kısa not')

export { uuid } from '../data/requestId'

const timeZone = 'Europe/Istanbul'
const clock = new Intl.DateTimeFormat('tr-TR', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const day = new Intl.DateTimeFormat('tr-TR', { timeZone, day: 'numeric', month: 'long', year: 'numeric' })
export const messageTime = (at: string) => clock.format(new Date(at))
export const messageDay = (at: string) => day.format(new Date(at))

export function messageDayLabel(at: string, now = Date.now()) {
  const date = messageDay(at)
  if (date === day.format(now)) return 'Bugün'
  if (date === day.format(now - 86_400_000)) return 'Dün'
  return date
}

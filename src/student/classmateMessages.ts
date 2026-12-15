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

export const isExpired = (e: unknown) => e instanceof Error && e.message === 'OTURUM_YOK'
export const isRefused = (e: unknown) => e instanceof Error && Object.hasOwn(ERR, e.message)
/** Bilinen kuralda kendi cümlesi, ağ hatasında sade bir cümle; teknik ayrıntı çocuğa gösterilmez. */
export const messageError = (e: unknown, fallback: string) => isRefused(e) ? ERR[(e as Error).message] : fallback

export const messageText = (m: ClassmateMessage) => m.text ?? (isQuickNote(m.note) ? QUICK_NOTES[m.note] : 'Kısa not')

/** İlk açılışta son birkaç mesaj görünür; okunmamışların hepsi içeride kalır. */
export function firstShown(messages: ClassmateMessage[], last = 4) {
  const unread = messages.findIndex((m) => m.unread)
  const start = Math.max(0, messages.length - last)
  return messages[unread < 0 ? start : Math.min(start, unread)]?.id ?? null
}

export { uuid } from '../data/requestId'

const clock = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const messageTime = (at: string) => clock.format(new Date(at))

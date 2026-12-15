// Demo modunun mesaj kuralları: Canlı modla aynı gönderim kuralları ve görünürlük.
import { cleanMessage, invalidMessageText, isQuickNote, MESSAGE_MAX_BYTES } from './messages'
import { outfitMessage } from './outfit'
import type { ClassmateMessage, Equipped, MessageInput, MessageThread, SentMessage } from './types'

export interface DemoMessage {
  id: string
  client_id: string
  sender_id: string
  recipient_id: string
  note: string | null
  text: string | null
  outfit?: Equipped
  status: 'pending' | 'approved' | 'rejected'
  created_at: number
  delivered_at: number | null
  read_at: number | null
  expires_at: number
}

const MINUTE = 60e3
const DAY = 86400e3
const KEEP = 30 * DAY
const at = (m: DemoMessage) => m.delivered_at ?? m.created_at

export const liveMessages = (all: DemoMessage[] | undefined, now = Date.now()) => (all ?? []).filter((m) => m.expires_at > now)

function view(m: DemoMessage, studentId: string): ClassmateMessage {
  const mine = m.sender_id === studentId
  return {
    id: m.id, mine, note: m.note, text: m.text,
    ...(m.outfit && { outfit: { ...m.outfit } }),
    status: !mine || m.status === 'approved' ? 'sent' : m.status,
    unread: !mine && m.read_at === null,
    at: new Date(at(m)).toISOString(),
  }
}

export function countUnread(all: DemoMessage[], studentId: string) {
  const counts: Record<string, number> = {}
  for (const m of all) if (m.recipient_id === studentId && m.status === 'approved' && m.read_at === null) counts[m.sender_id] = (counts[m.sender_id] ?? 0) + 1
  return counts
}

function messageWait(all: DemoMessage[], studentId: string, peerId: string, now: number) {
  const recent = all.filter((m) => m.status === 'approved' && m.expires_at > now &&
    ((m.sender_id === studentId && m.recipient_id === peerId) || (m.sender_id === peerId && m.recipient_id === studentId)))
    // Aynı milisaniyede eklenenlerden son eklenen daha yenidir.
    .reverse()
    .sort((a, b) => at(b) - at(a) || b.created_at - a.created_at)
  let run = 0
  let newer = now
  for (const m of recent.slice(0, 10)) {
    const delivered = at(m)
    if (m.sender_id !== studentId || newer - delivered >= MINUTE) break
    newer = delivered
    run++
  }
  const cooldown = run * 2000
  const ms = run ? Math.min(cooldown, Math.max(0, at(recent[0]) + cooldown - now)) : 0
  return { wait_ms: ms, wait_message_id: ms > 0 ? recent[0].id : null }
}

export function conversation(all: DemoMessage[], studentId: string, peerId: string, now = Date.now()): MessageThread {
  const fresh = (m: DemoMessage) => Number(m.recipient_id === studentId && m.read_at === null) // okunmamış, 50 sınırının dışında kalmasın
  const messages = all
    .filter((m) => (m.sender_id === studentId && m.recipient_id === peerId) ||
      (m.sender_id === peerId && m.recipient_id === studentId && m.status === 'approved'))
    .sort((a, b) => fresh(b) - fresh(a) || at(b) - at(a)).slice(0, 50)
    .sort((a, b) => at(a) - at(b)).map((m) => view(m, studentId))
  return { messages, ...messageWait(all, studentId, peerId, now) }
}

export function markRead(all: DemoMessage[], studentId: string, peerId: string, ids: string[], now = Date.now()) {
  for (const m of all) {
    if (ids.includes(m.id) && m.recipient_id === studentId && m.sender_id === peerId && m.status === 'approved') m.read_at ??= now
  }
}

export function addMessage(all: DemoMessage[], studentId: string, peerId: string, input: MessageInput, id: string, now = Date.now()): SentMessage {
  const note = input.note ?? null
  if (input.outfit !== undefined && (input.text !== undefined || input.note !== undefined)) throw new Error('MESAJ_GECERSIZ')
  const card = input.outfit === undefined ? undefined : outfitMessage(input.outfit)
  const text = card?.text ?? (input.text === undefined ? null : cleanMessage(input.text))
  if (input.text !== undefined && new TextEncoder().encode(input.text).length > MESSAGE_MAX_BYTES) throw new Error('MESAJ_BUYUK')
  if (!input.id || (note === null) === (text === null) || (note !== null && !isQuickNote(note)) ||
    (text !== null && invalidMessageText(text))) throw new Error('MESAJ_GECERSIZ')
  const same = all.find((m) => m.sender_id === studentId && m.client_id === input.id)
  if (same) {
    if (JSON.stringify(same.outfit) !== JSON.stringify(card?.outfit)) throw new Error('MESAJ_GECERSIZ')
    if (same.expires_at <= now || same.recipient_id !== peerId || same.note !== note || (!card && same.text !== text)) throw new Error('MESAJ_GECERSIZ')
    return { ...view(same, studentId), ...messageWait(all, studentId, peerId, now) }
  }
  const { wait_ms: wait } = messageWait(all, studentId, peerId, now)
  if (wait > 0) throw new Error(`MESAJ_BEKLE:${wait}`)
  const message: DemoMessage = {
    id, client_id: input.id, sender_id: studentId, recipient_id: peerId, note, text,
    ...(card && { outfit: card.outfit }),
    status: 'approved', created_at: now, delivered_at: now, read_at: null, expires_at: now + KEEP,
  }
  all.push(message)
  return { ...view(message, studentId), ...messageWait(all, studentId, peerId, now) }
}

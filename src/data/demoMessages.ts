// Demo modunun mesaj kuralları: Canlı modla aynı gönderim kuralları ve görünürlük.
import { cleanMessage, invalidMessageText, isQuickNote, MESSAGE_MAX_BYTES } from './messages'
import type { ClassmateMessage, MessageInput } from './types'

export interface DemoMessage {
  id: string
  client_id: string
  sender_id: string
  recipient_id: string
  note: string | null
  text: string | null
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

export function conversation(all: DemoMessage[], studentId: string, peerId: string) {
  const fresh = (m: DemoMessage) => Number(m.recipient_id === studentId && m.read_at === null) // okunmamış, 50 sınırının dışında kalmasın
  return all
    .filter((m) => (m.sender_id === studentId && m.recipient_id === peerId) ||
      (m.sender_id === peerId && m.recipient_id === studentId && m.status === 'approved'))
    .sort((a, b) => fresh(b) - fresh(a) || at(b) - at(a)).slice(0, 50)
    .sort((a, b) => at(a) - at(b)).map((m) => view(m, studentId))
}

export function markRead(all: DemoMessage[], studentId: string, peerId: string, ids: string[], now = Date.now()) {
  for (const m of all) {
    if (ids.includes(m.id) && m.recipient_id === studentId && m.sender_id === peerId && m.status === 'approved') m.read_at ??= now
  }
}

export function addMessage(all: DemoMessage[], studentId: string, peerId: string, input: MessageInput, id: string, now = Date.now()) {
  const note = input.note ?? null
  const text = input.text === undefined ? null : cleanMessage(input.text)
  if (input.text !== undefined && new TextEncoder().encode(input.text).length > MESSAGE_MAX_BYTES) throw new Error('MESAJ_BUYUK')
  if (!input.id || (note === null) === (text === null) || (note !== null && !isQuickNote(note)) ||
    (text !== null && invalidMessageText(text))) throw new Error('MESAJ_GECERSIZ')
  const own = all.filter((m) => m.sender_id === studentId)
  const same = own.find((m) => m.client_id === input.id)
  if (same) {
    if (same.recipient_id !== peerId || same.note !== note || same.text !== text) throw new Error('MESAJ_GECERSIZ')
    return view(same, studentId)
  }
  const within = (ms: number) => own.filter((m) => m.created_at > now - ms)
  if (note && within(10 * MINUTE).some((m) => m.recipient_id === peerId && m.note === note)) throw new Error('MESAJ_TEKRAR')
  if (within(MINUTE).length >= 5) throw new Error('MESAJ_HIZLI')
  if (within(DAY).length >= 30) throw new Error('MESAJ_GUNLUK')
  const message: DemoMessage = {
    id, client_id: input.id, sender_id: studentId, recipient_id: peerId, note, text,
    status: 'approved', created_at: now, delivered_at: now, read_at: null, expires_at: now + KEEP,
  }
  all.push(message)
  return view(message, studentId)
}

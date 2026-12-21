import {
  ACTIVITY_PAGE_SIZE, ACTIVITY_RETENTION_MS, describeActivity, isRemovedActivity, type ActivityEvent, type ActivityFilter,
} from './activity'

type Account = { id: string; display_name: string }
type ActivityStore = { events?: ActivityEvent[]; students: Account[] }

export function recentEvents(events: ActivityEvent[] | undefined) {
  const cutoff = Date.now() - ACTIVITY_RETENTION_MS
  return (events ?? []).filter(event => Date.parse(event.at) > cutoff && !isRemovedActivity(event))
}

export function recordActivity(
  db: ActivityStore, student: Account, kind: string, detail: string | null = null,
  source: ActivityEvent['source'] = 'server', peer?: Account,
) {
  db.events = recentEvents(db.events)
  const randomId = crypto.getRandomValues(new Uint32Array(4)).join('-')
  db.events.push({
    id: 'event:' + randomId, at: new Date().toISOString(), kind, source,
    detail: detail ? Array.from(detail.replace(/[\p{Cc}\s]+/gu, ' ').trim()).slice(0, 120).join('') || null : null,
    student_id: student.id, student_name: student.display_name,
    peer_id: peer?.id ?? null, peer_name: peer?.display_name ?? null,
  })
}

export function activityPage(db: ActivityStore, filter: ActivityFilter) {
  type Position = Pick<ActivityEvent, 'id' | 'at'>
  const compare = (a: Position, b: Position) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id)
  const all = recentEvents(db.events)
  // Son satır iki istek arasında silinse bile eski kayıtlara erişim sürer.
  const cursor = filter.before?.match(/^(\d{13})\/(.+)$/)
  const before = cursor ? { at: new Date(Number(cursor[1])).toISOString(), id: cursor[2] }
    : filter.before ? all.find(event => event.id === filter.before) : undefined
  if (filter.before && !before) return []
  const from = filter.from ? Date.parse(filter.from) : -Infinity
  const until = filter.until ? Date.parse(filter.until) : Infinity
  return all.filter((event) => {
    const has = (id: string) => event.student_id === id || event.peer_id === id
    const time = Date.parse(event.at)
    return (!filter.studentId || has(filter.studentId)) &&
      (!filter.peerId || (event.peer_id !== null && has(filter.peerId))) &&
      (!filter.category || describeActivity(event.kind).category === filter.category ||
        (filter.category === 'failures' && ['login_failed', 'login_locked'].includes(event.kind))) &&
      time >= from && time < until && (!before || compare(event, before) > 0)
  }).sort(compare).slice(0, ACTIVITY_PAGE_SIZE).map(event =>
    ({ ...event, cursor: Date.parse(event.at) + '/' + event.id }))
}

import { withWriteLock } from '../data/writeLock.ts'
import { lessons } from './lessons.ts'
import { position, rivals, type Match } from './match.ts'

export interface Notebook {
  match?: Match
  badges: string[]
  sound: boolean
  pinnedDay?: number
}
export type NotebookPatch = Partial<Omit<Notebook, 'pinnedDay'>>

interface BadgeChange {
  badges: string[]
  dailyDay?: number
}

export type Shelf = Pick<Storage, 'getItem' | 'setItem'>

const maxMoves = 1200
const maxRecordLength = 24_000

function knownBadges(...groups: unknown[]): string[] {
  return lessons.filter(l => groups.some(group => Array.isArray(group) && group.includes(l.id))).map(l => l.id)
}

function validMatch(match: Match | undefined): Match | undefined {
  if (!match || (match.mode !== 'pair' && match.mode !== 'computer') ||
    (match.round !== undefined && (typeof match.round !== 'string' || !/^[a-f0-9-]{36}$/.test(match.round))) ||
    (match.side !== 'w' && match.side !== 'b') || typeof match.level !== 'string' ||
    !Object.hasOwn(rivals, match.level) || !Array.isArray(match.moves) || match.moves.length > maxMoves) return
  try {
    position(match.moves)
    return { ...(match.round ? { round: match.round } : {}), mode: match.mode, level: match.level, side: match.side, moves: [...match.moves] }
  } catch { /* Bozuk maç, görev rozetlerini etkilemez. */ }
}

interface StoredNotebook {
  book: Notebook
  matchKnown: boolean
  badgesKnown: boolean
  soundKnown: boolean
  pinnedDayKnown: boolean
}

function decode(text: string | null): StoredNotebook {
  if (text && text.length <= maxRecordLength) {
    try {
      const value = JSON.parse(text)
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const book: Notebook = { badges: knownBadges(value.badges), sound: value.sound !== false }
        const match = validMatch(value.match)
        if (match) book.match = match
        const validBadges = Array.isArray(value.badges) && value.badges.every((badge: unknown) =>
          typeof badge === 'string' && book.badges.includes(badge))
        const soundKnown = typeof value.sound === 'boolean'
        // Eski defterde maçın yokluğu ancak diğer alanlar sağlamsa anlaşılır.
        // Yeni defterde ses veya rozet bozulsa da silinmiş maçı geri getirme.
        const matchKnown = !!match || (!Object.hasOwn(value, 'match') &&
          (value.noMatch === true || (validBadges && soundKnown)))
        if (validDay(value.pinnedDay) && firstChapterDone(book.badges)) book.pinnedDay = value.pinnedDay
        const pinnedDayKnown = book.pinnedDay !== undefined ||
          (!Object.hasOwn(value, 'pinnedDay') && validBadges && matchKnown)
        return { book, matchKnown, badgesKnown: validBadges && matchKnown, soundKnown, pinnedDayKnown }
      }
    } catch { /* Geçersiz eski kayıt. */ }
  }
  const empty = text === null
  return { book: { badges: [], sound: true }, matchKnown: empty, badgesKnown: empty, soundKnown: empty, pinnedDayKnown: empty }
}

function copyBook(book: Notebook): Notebook {
  const copy: Notebook = { badges: [...book.badges], sound: book.sound }
  if (book.pinnedDay !== undefined) copy.pinnedDay = book.pinnedDay
  if (book.match) copy.match = { ...book.match, moves: [...book.match.moves] }
  return copy
}

function prefix(a: Match, b: Match) {
  return a.round === b.round && a.mode === b.mode && a.side === b.side && a.level === b.level &&
    a.moves.length <= b.moves.length && a.moves.every((move, i) => move === b.moves[i])
}

export function sameMatch(a: Match | undefined, b: Match | undefined) {
  return a === b || (!!a && !!b && a.moves.length === b.moves.length && prefix(a, b))
}

interface SaveResult {
  book: Notebook
  status: 'saved' | 'error' | 'conflict'
  writeFailed?: true
}

export const changedMatchNotice = 'Diğer sekmede maç değişti. Son konumu aldık.'

export function saveFeedback(result: SaveResult, displayed: Match | undefined, earlierConflict = false) {
  // Menüde henüz okunamamış bir maçı geri yüklemek çakışma değildir.
  const conflict = earlierConflict || result.status === 'conflict' || (!!displayed && !sameMatch(displayed, result.book.match))
  const writeFailed = !!result.writeFailed
  const message = [
    conflict && changedMatchNotice,
    writeFailed && 'Bu cihazda kayıt yapılamadı. Kapatırsan son değişikliklerin kaybolabilir.',
  ].filter(Boolean).join(' ')
  return { conflict, writeFailed, message }
}

function merge(book: Notebook, patch: NotebookPatch, badgeChanges: BadgeChange[], reconcileDaily = false): Notebook {
  let progress = { badges: book.badges, pinnedDay: book.pinnedDay }
  for (const change of badgeChanges) {
    const next = advanceBadges(progress, change.badges, change.dailyDay)
    // Yazılamayan erken günlük ödülü, başka bir sekme normal rozet
    // aldığında sonraki denemede altıncı rozete dönüşmesin.
    if (reconcileDaily && next.pinnedDay === progress.pinnedDay) change.dailyDay = undefined
    progress = next
  }
  const merged: Notebook = { badges: progress.badges, sound: patch.sound ?? book.sound }
  if (progress.pinnedDay !== undefined) merged.pinnedDay = progress.pinnedDay
  const match = Object.hasOwn(patch, 'match') ? patch.match : book.match
  if (match) merged.match = match
  return merged
}

function recoverBook(stored: StoredNotebook, local: Notebook): Notebook {
  const match = stored.matchKnown ? stored.book.match : local.match
  // Bozuk kayıttan alınan geçerli rozetler, önceki kazanımları silmez.
  const badges = stored.badgesKnown ? stored.book.badges : knownBadges(stored.book.badges, local.badges)
  const pinnedDay = stored.pinnedDayKnown ? stored.book.pinnedDay : local.pinnedDay
  return {
    ...(match ? { match } : {}),
    ...(pinnedDay !== undefined && firstChapterDone(badges) ? { pinnedDay } : {}),
    badges,
    sound: stored.soundKnown ? stored.book.sound : local.sound,
  }
}

export function notebookStore(studentId: string, preview?: Shelf) {
  // İsim, sınıf, oturum anahtarı veya sunucu verisi yazılmaz. Öğretmen
  // önizlemesinde verilen geçici depo, bu tarayıcının asıl kaydına dokunmaz.
  const key = 'rota:chess:v1:' + studentId
  const shelf = () => preview ?? window.localStorage
  let cachedText: string | null | undefined
  let damaged = false
  let lastKnown: StoredNotebook = { book: { badges: [], sound: true }, matchKnown: false, badgesKnown: false, soundKnown: false, pinnedDayKnown: false }
  // İlk başarısız hamlenin diskteki dayanağı, sonraki yerel hamlelerle ilerlemez.
  let pending: { base?: Match; patch: NotebookPatch; badgeChanges: BadgeChange[]; book: Notebook; forward: boolean } | undefined
  let tail = Promise.resolve()

  function readStored(storage: Shelf) {
    const text = storage.getItem(key)
    if (cachedText !== text) {
      const stored = decode(text)
      lastKnown = {
        book: recoverBook(stored, lastKnown.book),
        matchKnown: stored.matchKnown || lastKnown.matchKnown,
        badgesKnown: stored.badgesKnown || lastKnown.badgesKnown,
        soundKnown: stored.soundKnown || lastKnown.soundKnown,
        pinnedDayKnown: stored.pinnedDayKnown || lastKnown.pinnedDayKnown,
      }
      damaged = !stored.matchKnown || !stored.badgesKnown || !stored.soundKnown || !stored.pinnedDayKnown
      cachedText = text
    }
  }

  async function save(patch: NotebookPatch, badgeChange: BadgeChange, expected: Notebook): Promise<SaveResult> {
    const moves = Object.hasOwn(patch, 'match')
    const unsavedMatch = !!pending && Object.hasOwn(pending.patch, 'match')
    if (moves && unsavedMatch && !sameMatch(expected.match, pending!.book.match)) {
      return { book: copyBook(pending!.book), status: 'conflict', writeFailed: true }
    }

    const base = unsavedMatch ? pending!.base : expected.match
    // Yalnız tek tek oynanmış hamlelerin ara konumları güvenli. Geri alma,
    // toplu değişiklik veya yeniden başlatma bu zinciri tamamen keser.
    const forward = (!unsavedMatch || pending!.forward) && (!moves ||
      (!!expected.match && !!patch.match && patch.match.moves.length === expected.match.moves.length + 1 &&
        prefix(expected.match, patch.match)))
    const changes = { ...pending?.patch, ...patch }
    // Erken çözülen günlük ile ardından gelen normal rozet aynı yazımda
    // birikse bile altıncı rozeti hangi işlemin getirdiğini koru.
    let badgeChanges = pending?.badgeChanges ?? []
    if (badgeChange.badges.length) badgeChanges = [...badgeChanges, badgeChange]
    let local = merge(pending?.book ?? expected, changes, badgeChanges)
    let conflict = false
    let reconciled = false
    function reconcile(current: Notebook): SaveResult | undefined {
      reconciled = true
      // Aynı konumdan aynı hamleye iki sekmede ulaşılabilir. Yalnız farklı
      // bir sonuca varan güncelleme, öteki sekmedeki ilerlemeyi ezer.
      const intermediate = forward && base && current.match && changes.match &&
        prefix(base, current.match) && prefix(current.match, changes.match)
      conflict = (moves || unsavedMatch) && !intermediate && !sameMatch(base, current.match) && !sameMatch(changes.match, current.match)
      if (conflict) {
        // Eski bir maç işleminin tümünü reddet. Bağımsız rozet ve ses
        // değişiklikleri ise diğer sekmedeki son konumla birleştirilebilir.
        delete changes.match
        if (moves) {
          badgeChanges = pending?.badgeChanges ?? []
          changes.sound = pending?.patch.sound
        }
        if (!badgeChanges.length && changes.sound === undefined) {
          pending = undefined
          return { book: copyBook(current), status: 'conflict' }
        }
      }
      local = merge(current, changes, badgeChanges, true)
    }
    function reconcileStored(storage: Shelf) {
      readStored(storage)
      const fallback = { ...expected, match: lastKnown.matchKnown ? undefined : validMatch(base) }
      return reconcile(recoverBook(lastKnown, fallback))
    }
    function commit(): SaveResult {
      const storage = shelf()
      const rejected = reconcileStored(storage)
      if (rejected) return rejected
      const text = JSON.stringify(local.match ? local : { ...local, noMatch: true })
      storage.setItem(key, text)
      cachedText = text
      damaged = false
      lastKnown = { book: local, matchKnown: true, badgesKnown: true, soundKnown: true, pinnedDayKnown: true }
      pending = undefined
      return { book: copyBook(local), status: conflict ? 'conflict' : 'saved' }
    }

    try {
      if (preview) return commit()
      // Desteklenen kilit alınamazsa kilitsiz yazıp başka sekmeyi ezme.
      return await withWriteLock('rota:chess:lock', key, commit)
    } catch {
      // Yazım gerçekleşmese de menüye bilinen başka bir dalı gösterebiliriz.
      // Burada yalnız okuruz. Okunamayan ya da bozuk veri yerel dalı silmez.
      if (!conflict) {
        try {
          const rejected = reconcileStored(shelf())
          if (rejected) return rejected
        } catch { /* Yerel maç eldeki tek kayıt. */ }
      }
      if (!reconciled && badgeChange.dailyDay !== local.pinnedDay) badgeChange.dailyDay = undefined
      pending = { base, patch: changes, badgeChanges, book: local, forward }
      return { book: copyBook(local), status: conflict ? 'conflict' : 'error', writeFailed: true }
    }
  }

  return {
    key,
    needsRepair() {
      let unreadable = false
      try { readStored(shelf()) }
      catch { unreadable = true }
      const { match, badges, sound } = lastKnown.book
      return (damaged || unreadable) && !!(match || badges.length || !sound)
    },
    read(): Notebook {
      try {
        readStored(shelf())
        // Bekleyen değişiklikler yalnız dokundukları alanları kapatır.
        if (pending) pending.book = merge(recoverBook(lastKnown, pending.book), pending.patch, pending.badgeChanges)
      } catch { /* Okuma engelinde bellekteki defter korunur. */ }
      return copyBook(pending?.book ?? lastKnown.book)
    },
    update({ badges, ...changes }: NotebookPatch, expected: Notebook, dailyDay?: number): Promise<SaveResult> {
      // Kilit beklenirken ikinci hamle, ses veya rozet gelebilir. Girdileri
      // burada kopyala, bu sekmedeki kayıtları çağrı sırasıyla işle.
      const snapshot = copyBook(expected)
      const badgeChange = { badges: knownBadges(badges), dailyDay }
      if (changes.match) {
        changes.match = validMatch(changes.match)
        if (!changes.match) return Promise.resolve({ book: snapshot, status: 'error', writeFailed: true })
      }
      const result = tail.then(() => save(changes, badgeChange, snapshot))
      tail = result.then(() => {})
      return result
    },
  }
}

// Türkiye saati UTC+3. Cihazın yerel saat dilimi gün seçimini değiştirmesin.
const dayMs = 86_400_000
const istanbulOffset = 3 * 3_600_000
const firstChapter = lessons.slice(0, 6)

export interface DailyVisit {
  day: number
  index: number
}

export function istanbulDay(now = new Date()) {
  return Math.floor((now.getTime() + istanbulOffset) / dayMs)
}

function firstChapterDone(badges: readonly string[]) {
  return firstChapter.every(lesson => badges.includes(lesson.id))
}

function validDay(day: unknown): day is number {
  // Date, Unix başlangıcından en çok 100 milyon gün uzaklığı temsil eder.
  return typeof day === 'number' && Number.isInteger(day) && Math.abs(day) <= 100_000_000
}

function rotationIndex(day: number, count: number) {
  return ((day % count) + count) % count
}

export function dailyCompletionDay(visit: DailyVisit | undefined, solvedDay: number, badge: string) {
  if (visit?.day === solvedDay && validDay(solvedDay) &&
    visit.index === rotationIndex(solvedDay, firstChapter.length) && firstChapter[visit.index]?.id === badge) {
    return solvedDay
  }
}

export function advanceBadges(book: Pick<Notebook, 'badges' | 'pinnedDay'>, won: readonly string[], dailyDay?: number) {
  const badges = knownBadges(book.badges, won)
  const pinsToday = validDay(dailyDay) && won.length === 1 &&
    firstChapter[rotationIndex(dailyDay, firstChapter.length)].id === won[0] &&
    !firstChapterDone(book.badges) && firstChapterDone(badges)
  return { badges, pinnedDay: pinsToday ? dailyDay : book.pinnedDay }
}

export function dailyIndex(day: number, badges: readonly string[], pinnedDay?: number) {
  const count = firstChapterDone(badges) && pinnedDay !== day ? lessons.length : firstChapter.length
  return rotationIndex(day, count)
}

export function dailyVisitAt(book: Pick<Notebook, 'badges' | 'pinnedDay'>, now = new Date()): DailyVisit {
  const day = istanbulDay(now)
  return { day, index: dailyIndex(day, book.badges, book.pinnedDay) }
}

export function untilMidnight(now: Date) {
  return (istanbulDay(now) + 1) * dayMs - (now.getTime() + istanbulOffset)
}

export function dailyRefreshDelay(now: Date) {
  // Odak değişmeden cihaz saati düzeltilirse takvim gününü tekrar denetle.
  return Math.min(untilMidnight(now), 60_000)
}

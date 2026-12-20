// Bireysel ödevi çocuğa tek tek gösterilecek adımlara böler. Yalnız öğretmenin yazdığı
// metinden çalışır: ilk paragraf yönerge, boş satırdan sonrası okuma metnidir.
// Tanınmayan cümle kaybolmaz; en yakın adıma olduğu gibi eklenir.

export type StepKind = 'prep' | 'read' | 'question' | 'count' | 'think' | 'write' | 'check' | 'photo' | 'send'

export interface TaskStep {
  kind: StepKind
  title: string
  lines: string[] // yönerge cümleleri (öğretmenin sözleri)
  text?: string // okuma metni / öykü
  question?: string // tırnak içindeki gerçek soru
  options?: string[] // tırnaklı seçenekler (ör. atasözleri)
  material?: string // yazarken kullanılacak kelimeler, tamamlanacak cümle
  shapes?: string[][] // sayılacak tek grup: satırlar → şekiller
  record?: boolean // ses kaydı bu adımda başlatılır
}

/** Öğrenci ve öğretmen ekranında aynı adım başlığını kullan. */
export function stepDisplayTitle(step: TaskStep) {
  const short = step.kind === 'read' && step.lines.length === 1 && step.lines[0].length < 38 && /sesli oku[.!]?$/u.test(step.lines[0])
  return step.kind === 'question' ? (step.options ? 'Seç ve söyle' : 'Cevabını sesli söyle') : short ? step.lines[0].replace(/[.!]$/, '') : step.title
}

type Kind = 'audio' | 'photo'

export function splitInstruction(text: string): { directions: string; reading: string } {
  const clean = text.replace(/\r\n?/g, '\n').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd()
  const gap = /\n(?:[^\S\n]*\n)+/.exec(clean)
  return gap
    ? { directions: clean.slice(0, gap.index), reading: clean.slice(gap.index + gap[0].length) }
    : { directions: clean, reading: '' }
}

export function paragraphs(reading: string): string[] {
  return reading.split(/\n(?:[^\S\n]*\n)+/).map(p => p.replace(/^(?:[^\S\n]*\n)+/, '').trimEnd()).filter(p => p.trim())
}

export function sentences(directions: string): string[] {
  return directions.split('\n')
    .flatMap(line => line.trim().split(/(?<=[.!?…])\s+(?=[\p{Lu}“"'‘«(])/u))
    .map(s => s.trim()).filter(Boolean)
}

const low = (s: string) => s.toLocaleLowerCase('tr')
const has = (s: string, re: RegExp) => re.test(low(s))
const W = '(?<!\\p{L})' // kelime başı (Türkçe harflerle)
const E = '(?!\\p{L})'
const re = (src: string) => new RegExp(src, 'u')

const RECORD_START = re(`^(?:ses )?kayd(?:ı|ını) (?:başlat|aç)[.!]?$`) // yalnız tek başına olan tatbikat
const PREP = re(`${W}(?:hazırla|hazırlan|hazır ol)${E}|not verilmeyecek|not yok|kopya|kendin dene|büyüğün|${W}sen yap|sessiz bir yer`)
const CHECK = re(`${W}yazdığın|${W}yazını${E}|kontrol et`)
const PHOTO = re('fotoğraf')
const WRITE = re(`${W}yaz${E}|${W}yazın${E}|cümle kur|tamamla|boşluk bırak|oturt|${W}çiz${E}`)
const COUNT = re(`${W}say${E}|kaç tane|${W}sayarak${E}`)
const ANSWER = re(`aynı kayıtta|cevapla|yanıtla|${W}söyle${E}|anlat${E}`)
const QUOTED_QUESTION = /[“"«]([^”"»]*\?)\s*[”"»]/u
const OPEN_QUOTE = /^[“"«‘']/u
const CLOSE_QUOTE = /[”"»’']$/u

const isQuestion = (s: string) => /\?[”"»’']?$/.test(s)
const isShapes = (p: string) => !/[\p{L}\p{N}]/u.test(p) && /\S/.test(p)
const isOptions = (p: string) => p.split('\n').every(l => OPEN_QUOTE.test(l.trim()) && CLOSE_QUOTE.test(l.trim()))
const isCompletion = (p: string) => /(?:…|\.{3,}|_{3,})\s*$/u.test(p.trim())

const SHAPE_NAMES: [RegExp, string][] = [
  [/[★☆⭐✩✪✭]/u, 'Yıldızları'], [/[■□▪▫◼◻⬛⬜]/u, 'Kareleri'], [/[▲△▴▵⯅◭◮]/u, 'Üçgenleri'],
  [/[●○•◯⚫⚪]/u, 'Daireleri'], [/[♥❤♡]/u, 'Kalpleri'], [/[◆◇♦]/u, 'Baklavaları'],
]
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1)

// "Önce yıldızları, sonra tüm kareleri, en son tüm üçgenleri say." → grup adları
function orderNames(s: string): string[] {
  if (!has(s, /önce/) || !has(s, /sonra|en son/)) return []
  return s.replace(/\s*(?:say|sayın)[.!]?\s*$/iu, '')
    .split(/,|\bve\b/u)
    .map(part => part.replace(/^\s*(?:önce|sonra|daha sonra|en son|ardından)\s+/iu, '').trim())
    .filter(Boolean)
}

function shapeRows(p: string): string[][] {
  return p.split('\n').map(line => line.trim().split(/\s+/u).filter(Boolean)).filter(row => row.length)
}

const DEFAULT_PREP: Record<Kind, string[]> = {
  audio: ['Sessiz bir yere geç.'],
  photo: ['Kalemini ve defterini hazırla.'],
}

export function buildTaskSteps(task: { kind: Kind; instruction: string }): TaskStep[] {
  const { directions, reading } = splitInstruction(task.instruction)
  const parts = paragraphs(reading)
  const audio = task.kind === 'audio'

  const prep: string[] = []
  const steps: TaskStep[] = []
  const all = sentences(directions)
  // Hazırlık yalnız baştaki hazırlık cümleleridir; aradaki "hazırla" kaybolmasın diye işin içinde kalır.
  let i = 0
  while (i < all.length && has(all[i], PREP) && !isQuestion(all[i])) prep.push(all[i++])
  const rest = all.slice(i)
  // Sesli ödevde şekil yalnız açık sayma, seçenek yalnız açık seçme isteğinde ayrılır; yoksa hepsi okunacak metindir.
  const shapes = parts.filter(p => isShapes(p) && (!audio || rest.some(s => has(s, COUNT))))
  const options = parts.filter(p => !shapes.includes(p) && isOptions(p) && (!audio || rest.some(s => has(s, /seç|hangi/))))
  const completions = audio ? [] : parts.filter(p => !shapes.includes(p) && !options.includes(p) && isCompletion(p))
  const texts = parts.filter(p => !shapes.includes(p) && !options.includes(p) && !completions.includes(p))
  const prepStep = { kind: 'prep', title: 'Hazırlan', lines: prep.length ? prep : DEFAULT_PREP[task.kind] } as const
  if (audio) steps.push(prepStep)

  if (audio) {
    const act: string[] = [] // okuma / iş cümleleri
    const ask: string[] = [] // soru adımı cümleleri
    const count: string[] = []
    let question: string | undefined
    let order: string[] = []
    let orderLine = ''
    let asking = false
    for (const s of rest) {
      if (has(s, RECORD_START)) continue // "Kaydı başlat ve ... anlat." gibi ek yönerge atlanmaz
      const quoted = QUOTED_QUESTION.exec(s)
      if (quoted && !question) {
        question = quoted[1].trim()
        const left = s.replace(quoted[0], '').replace(/\s+/g, ' ').trim()
        ask.push(has(left, /^(?:sonra |şimdi )?(?:aynı kayıtta )?(?:bu )?sorusunu (?:cevapla|yanıtla)\.?$/)
          ? (has(left, /aynı kayıtta/) ? 'Aynı kayıtta bu soruyu cevapla.' : 'Bu soruyu cevapla.')
          : s)
        asking = true
      } else if (shapes.length && has(s, COUNT)) {
        const names = orderNames(s)
        if (names.length === shapes.length && !orderLine) { order = names; orderLine = s } else count.push(s)
      } else if (isQuestion(s) || asking || (ask.length === 0 && act.length > 0 && has(s, ANSWER))) {
        ask.push(s)
        asking = true
      } else act.push(s)
    }
    if (shapes.length) {
      if (texts.length || act.length) steps.push({ kind: 'read', title: 'Sesli oku', lines: act, text: texts.join('\n\n') || undefined, record: true })
      shapes.forEach((p, n) => {
        const name = order[n] ?? SHAPE_NAMES.find(([r]) => r.test(p))?.[1] ?? 'Şekilleri'
        steps.push({
          kind: 'count', title: `${cap(name)} say`, lines: count,
          shapes: shapeRows(p), record: n === 0 && !(texts.length || act.length),
        })
      })
    } else {
      steps.push({ kind: 'read', title: texts.length ? 'Sesli oku' : 'Kaydet', lines: act, text: texts.join('\n\n') || undefined, record: true })
    }
    if (ask.length || question || options.length) {
      steps.push({ kind: 'question', title: options.length ? 'Seç ve söyle' : 'Soruyu cevapla', lines: ask, question, options: options.length ? options.flatMap(p => p.split('\n').map(l => l.trim())) : undefined })
    }
    // Sıra cümlesi ad olarak kullanılmadıysa ilk sayma adımında kalsın.
    if (shapes.length && !order.length && orderLine) steps.find(s => s.kind === 'count')?.lines.unshift(orderLine)
    steps.push({ kind: 'send', title: 'Dinle ve gönder', lines: [] })
    return steps
  }

  // Fotoğraf: düşün (öykü) → yaz → oku/kontrol et → fotoğraf
  const before: string[] = [] // ilk yazma cümlesinden önceki bağlam/soru cümleleri
  const write: string[] = []
  const check: string[] = []
  const photo: string[] = []
  for (const s of rest) {
    if (has(s, PHOTO)) photo.push(s)
    else if (has(s, CHECK)) check.push(s)
    else if (has(s, WRITE)) write.push(s)
    else if (photo.length) photo.push(s)
    else if (check.length) check.push(s)
    else if (write.length) write.push(s)
    else before.push(s)
  }
  const story = completions.length && texts.length
  if (story) steps.push({ kind: 'think', title: 'Oku ve düşün', lines: before, text: texts.join('\n\n') })
  const writeLines = story ? write : [...before, ...write]
  const writeMaterial = (story ? parts.filter(p => !texts.includes(p)) : parts).join('\n\n') // öğretmenin sırası korunur
  const writes = write.length > 0
  if (prep.length || writes) steps.unshift(prepStep)
  if (writeLines.length || writeMaterial) {
    steps.push({ kind: 'write', title: writes ? 'Defterine yaz' : 'Yap', lines: writeLines, material: writeMaterial || undefined })
  }
  if (writes || check.length) steps.push({ kind: 'check', title: 'Yazını kontrol et', lines: check.length ? check : ['Yazdığını bir kez oku.'] })
  steps.push({ kind: 'photo', title: 'Fotoğrafını çek', lines: photo.length ? photo : [writes ? 'Defterinin fotoğrafını çek.' : 'Fotoğrafını çek.'] })
  return steps
}

// Aynı teslim saatinde "1. …", "2. …" diye numaralı ödevler sırayla, tek tek açılır.
export function seriesNumber(title: string): number | null {
  const m = /^\s*(\d{1,2})\s*[.)-]\s*\S/u.exec(title)
  return m ? Number(m[1]) : null
}

type Ordered = { id: string; title: string; closes_at: string }
const seriesKey = (task: Ordered) => seriesNumber(task.title) === null ? null : String(Date.parse(task.closes_at))

/** Listede görünecek bekleyen ödevler: her serinin yalnız en küçük numaralısı, ilgisizler aynen. */
export function visibleTasks<T extends Ordered>(pending: T[]): T[] {
  const groups = new Map<string, T[]>()
  for (const task of pending) {
    const key = seriesKey(task)
    if (key !== null) groups.set(key, [...groups.get(key) ?? [], task])
  }
  const shown = new Set<string>()
  for (const group of groups.values()) {
    const min = Math.min(...group.map(task => seriesNumber(task.title)!))
    for (const task of group) if (seriesNumber(task.title) === min) shown.add(task.id)
  }
  const out: T[] = []
  const placed = new Set<string>()
  for (const task of pending) {
    const key = seriesKey(task)
    if (key === null) { out.push(task); continue }
    if (placed.has(key)) continue
    placed.add(key)
    out.push(...groups.get(key)!.filter(t => shown.has(t.id))) // seri ilk göründüğü yerde, en küçük numarayla
  }
  return out
}

/** Gönderilen ödevden sonra aynı serideki sıradaki bekleyen ödev. */
export function nextInSeries<T extends Ordered>(pending: T[], done: Ordered): T | null {
  const key = seriesKey(done)
  if (key === null) return null
  const n = seriesNumber(done.title)!
  const visible = visibleTasks(pending.filter(task => task.id !== done.id)).filter(task => seriesKey(task) === key)
  return visible.find(task => seriesNumber(task.title)! > n) ?? visible[0] ?? null
}

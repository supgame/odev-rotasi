// Demo modu: Supabase bağlanana kadar her şey bu tarayıcının localStorage'ında.
// Kurallar SOZLESME.md ile aynı (puanlama, yıldız, kilit), böylece canlıya geçince davranış değişmez.
import { matchWinter } from '../winter/model'
import { SHOP_ITEMS } from './shopItems'
import { NEWLY_PRICED } from '../avatar/repriced'
import { reviewItems } from '../review/ReviewBank'
import { deleteDemoTaskMedia, expireDemoTaskMedia, readDemoTaskMedia, saveDemoTaskMedia } from './demoTaskMedia'
import { APP_ACTIVITY_KINDS, type ActivityEvent } from './activity'
import { activityPage, recentEvents, recordActivity } from './demoActivity'
import { demoSocial, gameBalance, newSocialStore, type DemoSocialStore } from './demoSocial'
import { equippedTogether, gradeAssignment, gradeWorkbook, hasOpenQuestion, publicAssignment, workbookAnswers, workbookHtml } from './studentRules'
import { validateTaskMedia, validateTaskSubmission } from './taskMedia'
import type { Api, CurrentCup, DraftAnswers, Equipped, Slot, TeacherTask, Question, StudentHome, Task, TAssignment, TClass, TStudent, TSubmission } from './types'

interface DB {
  cls: TClass
  students: (Omit<TStudent, 'stars'> & { stars_bonus: number; equipped: Equipped })[]
  assignments: TAssignment[]
  submissions: (TSubmission & { assignment_id: string })[]
  purchases: { student_id: string; item_id: string; price_paid?: number }[]
  sessions: Record<string, string>
  fails: Record<string, number[]>
  teacher: boolean
  tasks?: TeacherTask[]
  events?: ActivityEvent[]
  races?: { id: string }[] // Önceki demo kayıtlarını yalnız öğrenci silinirken temizle.
  social?: DemoSocialStore
  drafts?: { assignment_id: string; student_id: string; answers: DraftAnswers; updated_at: string }[]
  /** 0044 ile aynı: yalnız tekrar oyununun en iyi puanı (0-6). */
  reviewScores?: { assignment_id: string; student_id: string; best_score: number }[]
}

// 0044 ile aynı kurallar: yalnız sunu1 seti, 6 tur, çözüm sunucuda (burada demo veritabanında).
const REVIEW_KEY = [1, 2, 0, 2, 1, 0]
// 0044 öncesi demo alımında fiyat alanı yoksa o günkü fiyat düşülür; eski ödeme yeni fiyatla değişmez.
const PRICE_BEFORE_0044: Readonly<Record<string, number>> = { pet_capybara: 80, pet_kuromi: 80 }

// Eski, ücretsiz Mangala ekranı yeni davetleri okuyamaz ve onaylayamaz.
const LEGACY_KEY = 'odevrotasi_demo_v1'
const KEY = 'odevrotasi_demo_v2'
const teacherSessions = new Set<(teacherId: string | null) => void>()
const CATALOG = new Map(SHOP_ITEMS.map((item) => [item.id, item]))
const uid = () => Math.random().toString(36).slice(2, 10)
const PIN = /^[1-9][0-9]{4}$/
// Uydurma demo şifreleri. Öğretmen panelinde “Şifreleri göster” ile görünür.
const SAMPLE_PINS = ['24681', '35792', '46813', '57924', '68135', '79246', '81357', '92468', '13579', '40628']

/** 0046 new_pin ile aynı: sınıfta benzersiz 5 hane; tek rakamlı ve ardışık sayılar çıkmaz. */
function newPin(students: { pin: string | null }[]) {
  const used = new Set(students.map(student => student.pin))
  let pin: string
  do { pin = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000) }
  while (used.has(pin) || /^(.)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin))
  return pin
}

function seed(): DB {
  const now = Date.now()
  const opens = new Date(now - 3600e3).toISOString()
  const closes = new Date(now + 5 * 86400e3).toISOString()
  const pins = SAMPLE_PINS.values()
  const s = (display_name: string, animal: string, grade: 3 | 4, equipped: Equipped = {}) => ({
    id: uid(), display_name, animal, grade, pin: pins.next().value!, stars_bonus: 0, equipped, gender: null,
  })
  const q3: Question[] = [
    { id: 'q1', type: 'mc', text: '345 + 128 işleminin sonucu kaçtır?', options: ['463', '473', '483', '373'], answer: 1, explanation: 'Birler: 5+8=13, 3 yaz 1 elde. Onlar: 4+2+1=7. Yüzler: 3+1=4. Sonuç 473.' },
    { id: 'q2', type: 'tf', text: '500 sayısı 499 sayısından büyüktür.', options: ['Doğru', 'Yanlış'], answer: 0, explanation: '500, 499’dan 1 fazladır.' },
    { id: 'q3', type: 'mc', text: '“Kitap” kelimesinin eş anlamlısı hangisidir?', options: ['Defter', 'Betik', 'Kalem', 'Sayfa'], answer: 1, explanation: 'Kitap ile betik aynı anlamdadır.' },
    { id: 'q4', type: 'mc', text: 'Hangisi bir duyu organımızdır?', options: ['Kalp', 'Mide', 'Burun', 'Akciğer'], answer: 2, explanation: 'Burnumuzla koku alırız, burun bir duyu organıdır.' },
    { id: 'q5', type: 'tf', text: 'Trafik ışığında kırmızı yanınca karşıdan karşıya geçeriz.', options: ['Doğru', 'Yanlış'], answer: 1, explanation: 'Kırmızıda durur, yeşilde geçeriz.' },
  ]
  const q4: Question[] = [
    { id: 'q1', type: 'mc', text: '3 254 sayısında 2 rakamının basamak değeri kaçtır?', options: ['2', '20', '200', '2000'], answer: 2, explanation: '2 yüzler basamağında, değeri 200.' },
    { id: 'q2', type: 'tf', text: 'Mıknatıs tahta parçasını çeker.', options: ['Doğru', 'Yanlış'], answer: 1, explanation: 'Mıknatıs demir, nikel, kobalt gibi maddeleri çeker; tahtayı çekmez.' },
    { id: 'q3', type: 'mc', text: '“Gözden düşmek” deyiminin anlamı nedir?', options: ['Yere düşmek', 'Değerini kaybetmek', 'Gözü ağrımak', 'Uyumak'], answer: 1, explanation: 'Gözden düşmek: eski değerini, sevgisini yitirmek.' },
    { id: 'q4', type: 'mc', text: '48 ÷ 6 işleminin sonucu kaçtır?', options: ['6', '7', '8', '9'], answer: 2, explanation: '6 × 8 = 48.' },
    { id: 'q5', type: 'tf', text: 'Kültürel mirasımız geçmişten bugüne gelen değerlerimizdir.', options: ['Doğru', 'Yanlış'], answer: 0, explanation: 'Atasözleri, el sanatları, tarihi yapılar kültürel mirasımızdır.' },
  ]
  return {
    cls: { name: '3-4. Sınıf', code: 'DOGANLI', goal_target: 300, goal_reward: '' },
    students: [
      s('Ali', '🦁', 3), s('Elif', '🐱', 3), s('Mert', '🐶', 3), s('Zeynep', '🦊', 3), s('Yusuf', '🐼', 3),
      s('Ayşe', '🐰', 4), s('Emir', '🐯', 4), s('Defne', '🐨', 4), s('Ömer', '🐸', 4), s('Nehir', '🐵', 4),
    ],
    assignments: [
      { id: uid(), grade: 3, title: 'Örnek: 28-29 Kasım Tekrar Ödevi', opens_at: opens, closes_at: closes, questions: q3 },
      { id: uid(), grade: 4, title: 'Örnek: 28-29 Kasım Tekrar Ödevi', opens_at: opens, closes_at: closes, questions: q4 },
    ],
    submissions: [],
    purchases: [],
    sessions: {},
    fails: {},
    teacher: false,
  }
}

function readDemo(raw: string | null): DB | undefined {
  if (!raw) return
  try {
    const db: DB = JSON.parse(raw)
    if (typeof db?.cls?.name !== 'string' || typeof db.cls.code !== 'string' ||
        !Array.isArray(db.students) || !db.students.every(s => typeof s?.id === 'string') ||
        !Array.isArray(db.assignments) || !Array.isArray(db.submissions) || !Array.isArray(db.purchases) ||
        !db.sessions || typeof db.sessions !== 'object' || Array.isArray(db.sessions) ||
        !db.fails || typeof db.fails !== 'object' || Array.isArray(db.fails) ||
        (db.tasks !== undefined && !Array.isArray(db.tasks))) return
    db.teacher = db.teacher === true
    return db
  } catch { /* Geçersiz deneme kaydı ilk açılış gibi ele alınır. */ }
}

function load(persistChanges = true): DB {
  const current = localStorage.getItem(KEY)
  const latest = readDemo(current)
  const fallback = latest ? null : localStorage.getItem(LEGACY_KEY)
  const db = latest ?? readDemo(fallback)
  if (db) {
    if (!latest && current !== null) {
      // Bozuk v2 yerine sağlam sınıfı kurtar, eski sekmenin oturumunu yeniden açma.
      db.sessions = {}
      db.teacher = false
    }
    // Yalnız kayıtta gerçekten takılmış olanları koru. Görsel varsayılanlar satın alma sayılmaz.
    for (const student of db.students) {
      for (const [slot, item] of Object.entries(student.equipped ?? {})) {
        if (item && NEWLY_PRICED[item] && CATALOG.get(item)?.slot === slot &&
            !db.purchases.some(p => p.student_id === student.id && p.item_id === item)) {
          db.purchases.push({ student_id: student.id, item_id: item, price_paid: 0 })
        }
      }
    }
    // Eski kayıtta şifre yoksa ya da 4 haneliyse yenisi hemen saklanır ve eski oturumu kapanır.
    let changed = false
    for (const student of db.students) {
      if (student.pin && PIN.test(student.pin)) continue
      student.pin = newPin(db.students)
      for (const [token, id] of Object.entries(db.sessions)) if (id === student.id) delete db.sessions[token]
      changed = true
    }
    if ((persistChanges || changed) && !latest) {
      // Yeni kayıt yazılamazsa eski demo verisini koru.
      try {
        localStorage.setItem(KEY, JSON.stringify(db))
        if (localStorage.getItem(LEGACY_KEY) === fallback) localStorage.removeItem(LEGACY_KEY)
      } catch {
        // İkinci kopya sığmadığında sağlam v1 yerinde kalır. Bozuk v2'yi
        // ancak oturumları temizlenmiş sınıfı güvenle kaydettikten sonra kaldır.
        if (current !== null && localStorage.getItem(KEY) === current && localStorage.getItem(LEGACY_KEY) === fallback) {
          // Önce eski kayıttan yalnız oturumları çıkar. PIN yenilemesi
          // yer gerektirebilir, onu bozuk kopyanın alanı açılınca kaydet.
          const clean = { ...readDemo(fallback), sessions: {}, teacher: undefined }
          localStorage.setItem(LEGACY_KEY, JSON.stringify(clean))
          localStorage.removeItem(KEY)
          save(db)
        } else if (changed) save(db)
      }
    } else if (changed) save(db)
    if (!persistChanges) return db
    // Kaldırılan sohbetin yazışmaları ve hareketleri tarayıcıda da kalmasın.
    const old = db as DB & { messages?: unknown; immediateMessages?: unknown }
    const events = recentEvents(db.events)
    if ('messages' in old || 'immediateMessages' in old || events.length !== (db.events?.length ?? 0)) {
      delete old.messages
      delete old.immediateMessages
      db.events = events
      save(db)
    }
    return db
  }
  const initial = seed()
  if (persistChanges) save(initial)
  return initial
}
// Kota taşıma için yetersizse normal demo düzenlemeleri var olan kayda sığabilir.
// Yıldızlı maçları eski sekmelerin okuyabildiği alana hiçbir zaman yazma.
function usingLegacyStorage() {
  return localStorage.getItem(KEY) === null && localStorage.getItem(LEGACY_KEY) !== null
}

function save(db: DB) {
  try {
    localStorage.setItem(usingLegacyStorage() ? LEGACY_KEY : KEY, JSON.stringify(db))
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error
    throw new Error('Deneme kaydedilemedi. Tarayıcının depolama alanını kontrol et.')
  }
}

const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120))

function stars(db: DB, sid: string) {
  const st = db.students.find((x) => x.id === sid)!
  const earned = db.submissions.filter((x) => x.student_id === sid).reduce((a, b) => a + b.stars_earned, 0)
  const spent = db.purchases.filter((p) => p.student_id === sid)
    .reduce((a, p) => a + (p.price_paid ?? (NEWLY_PRICED[p.item_id] ? 0 : PRICE_BEFORE_0044[p.item_id] ?? CATALOG.get(p.item_id)?.price ?? 0)), 0)
  const gameFees = (db.social?.fees ?? []).filter(fee => fee.student === sid).reduce((total, fee) => total + fee.paid, 0)
  const gameRewards = (db.social?.rewards ?? []).filter(r => r.student === sid).length * 2
  return gameBalance(db.social, sid, earned + st.stars_bonus + gameRewards - spent - gameFees)
}

function bySession(db: DB, token: string) {
  const sid = db.sessions[token]
  const st = db.students.find((x) => x.id === sid)
  if (!st) throw new Error('OTURUM_YOK')
  return st
}

function canEquip(db: DB, studentId: string, slot: Slot, itemId: string) {
  return CATALOG.get(itemId)?.slot === slot &&
    db.purchases.some((purchase) => purchase.student_id === studentId && purchase.item_id === itemId)
}

function activeFor(db: DB, g: number, now: number) {
  return db.assignments
    .filter((a) => a.grade === g && Date.parse(a.opens_at) <= now && now < Date.parse(a.closes_at))
    .sort((a, b) => Date.parse(b.opens_at) - Date.parse(a.opens_at))[0]
}

// read_workbook / submit_workbook ile aynı: kendi sınıfı, açılış-kapanış arası, geçerli defter.
function openWorkbook(db: DB, st: DB['students'][number], assignmentId: string) {
  const a = db.assignments.find((x) => x.id === assignmentId)
  const now = Date.now()
  if (!a || a.grade !== st.grade || now < Date.parse(a.opens_at) || now > Date.parse(a.closes_at)) throw new Error('SET_KAPALI')
  if (workbookHtml(a) === null) throw new Error('DEFTER_YOK')
  return a
}

function nextFor(db: DB, grade: number, now: number) {
  return db.assignments
    .filter((item) => item.grade === grade && Date.parse(item.opens_at) > now)
    .sort((left, right) => Date.parse(left.opens_at) - Date.parse(right.opens_at))[0]
}

function homeFor(db: DB, st: DB['students'][number], a: TAssignment | undefined, next: TAssignment | undefined): StudentHome {
  const sub = a && db.submissions.find((x) => x.assignment_id === a.id && x.student_id === st.id)
  const home: StudentHome = {
    me: { id: st.id, display_name: st.display_name, animal: st.animal, grade: st.grade, stars: stars(db, st.id), equipped: st.equipped ?? {}, gender: st.gender ?? null },
    owned: db.purchases.filter((p) => p.student_id === st.id).map((p) => p.item_id),
    assignment: a ? publicAssignment(a) : null,
    my_result: sub && a
      ? sub.source === 'kagit'
        ? { correct: sub.correct, total: sub.total, stars_earned: sub.stars_earned, items: [] }
        : hasOpenQuestion(a.questions) ? gradeWorkbook(a, sub.answers) : gradeAssignment(a, sub.answers as Record<string, number>)
      : null,
    // student_home ile aynı sözleşme. Açık ödev my_result içindedir.
    past: db.submissions.filter((x) => x.student_id === st.id && x.assignment_id !== a?.id).map((x) => ({
      title: db.assignments.find((a2) => a2.id === x.assignment_id)?.title ?? '?',
      correct: x.correct, total: x.total, stars_earned: x.stars_earned, created_at: x.created_at,
    })),
    classmates: db.students.filter((s) => s.id !== st.id).map((s) => ({ id: s.id, display_name: s.display_name, animal: s.animal, equipped: s.equipped ?? {}, gender: s.gender ?? null })),
    goal: {
      target: db.cls.goal_target,
      reward: db.cls.goal_reward,
      current: db.submissions.reduce((acc, x) => acc + x.stars_earned, 0) + db.students.reduce((acc, s) => acc + s.stars_bonus, 0),
    },
  }
  if (sub && home.my_result) home.my_result.stars_earned = sub.stars_earned
  if (!a) {
    home.next_opens_at = next?.opens_at ?? null
    if (next) {
      // 0033 ile aynı standart haftalık başlık. Serbest başlığı açılıştan önce çıkarma.
      const match = /^[A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* ve [A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* [0-9]{2}\.[0-9]{2}\.[0-9]{2}–[0-9]{2}\.[0-9]{2}\.[0-9]{2} ([^\s/](?:[^/\r\n]*[^\s/])?) \/ ([^\s/](?:[^/\r\n]*[^\s/])?)$/.exec(next.title)
      if (match && match[0] === next.title) home.next_topics = match.slice(1)
    }
  }
  return home
}

function tasksFor(db: DB, studentId: string, now: number): Task[] {
  return (db.tasks ?? []).flatMap(({ id, title, instruction, kind, closes_at, recipients }) => {
    const recipient = recipients.find(r => r.student_id === studentId)
    return recipient && Date.parse(closes_at) > now
      ? [{ id, title, instruction, kind, closes_at, submitted_at: recipient.submitted_at }] : []
  }).sort((a, b) => Number(!!a.submitted_at) - Number(!!b.submitted_at))
}

// IndexedDB dosyaları yerel JSON kaydından ayrı sürümlenir. Önceki teslimleri aynı anahtarla oku ve sil.
const taskKey = (id: string, sid: string) => 'odevrotasi_demo_v1_task_' + id + '_' + sid

function teacherDB(persistChanges = true) {
  const db = load(persistChanges)
  if (!db.teacher) throw new Error('YETKISIZ')
  return db
}

function saveTasks(db: DB) {
  // Dosya kaydından sonra kota hatası olursa teslim edilmiş gibi gösterme.
  save(db)
}

function taskForSubmit(db: DB, token: string, id: string) {
  const student = bySession(db, token)
  const task = db.tasks?.find(t => t.id === id)
  const recipient = task?.recipients.find(r => r.student_id === student.id)
  if (!task || !recipient) throw new Error('SET_KAPALI')
  if (recipient.submitted_at) throw new Error('ZATEN_GONDERILDI')
  if (Date.parse(task.closes_at) <= Date.now()) throw new Error('SET_KAPALI')
  return { task, recipient }
}

function appActivityDetail(db: DB, student: DB['students'][number], kind: string, detail?: string): string | null {
  const invalid = new Error('ETKINLIK_GECERSIZ')
  switch (kind) {
    case 'homework_open': case 'result': case 'answers_view': {
      const assignment = db.assignments.find(assignment => assignment.id === detail && assignment.grade === student.grade)
      if (!assignment) throw invalid
      return assignment.title
    }
    case 'task_open': case 'task_file': case 'task_record': case 'task_play': case 'task_photo': {
      const task = db.tasks?.find(task => task.id === detail && task.recipients.some(r => r.student_id === student.id))
      if (!task) throw invalid
      return task.title
    }
    case 'question':
      if (!detail || !/^[1-9]\d{0,3}$/.test(detail)) throw invalid
      return detail + '. soru'
    case 'answer': {
      const answer = detail && /^([1-9]\d{0,3}) ([A-D])$/.exec(detail)
      if (!answer) throw invalid
      return answer[1] + '. soru · ' + answer[2]
    }
    case 'shop_tab': {
      const labels: Record<string, string> = {
        skin: 'Ten rengi', fshape: 'Yüz şekli', ears: 'Kulak', eyes: 'Göz', cheek: 'Yanak',
        hair: 'Saç', hcolor: 'Saç rengi', hat: 'Şapka', glasses: 'Gözlük', clothes: 'Kıyafet',
        ccolor: 'Kıyafet rengi', face: 'Yüz', mouth: 'Ağız', nose: 'Burun', brow: 'Kaş',
        eshape: 'Göz biçimi', pet: 'Hayvan', pose: 'Poz', bg: 'Arka plan', held: 'Elimdeki eşya',
      }
      if (!detail || !Object.hasOwn(labels, detail)) throw invalid
      return labels[detail]
    }
    case 'shop_filter': {
      const labels: Record<string, string> = { all: 'Tümü', kiz: 'Kız', erkek: 'Erkek', unisex: 'Herkese uygun' }
      if (!detail || !Object.hasOwn(labels, detail)) throw invalid
      return labels[detail]
    }
    case 'try_on': case 'buy_open': case 'try_off':
      if (detail === undefined && kind === 'try_off') return 'Tüm denemeler'
      if (!detail || !/^[a-z][a-z0-9_]{0,119}$/.test(detail)) throw invalid
      if (kind === 'buy_open' && !CATALOG.has(detail)) throw invalid
      return CATALOG.get(detail)?.name ?? null
    default:
      if (detail !== undefined) throw invalid
      return null
  }
}

// 0043 save_homework_progress ile aynı kontrol. Tek geçersiz anahtar bütün isteği reddeder.
const DRAFT_LETTER = /[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/
const chars = (text: string) => Array.from(text).length
export function progressChanges(questions: Pick<Question, 'id' | 'type' | 'options'>[], changes: unknown): { put: DraftAnswers; clear: string[] } {
  const invalid = new Error('CEVAP_GECERSIZ')
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw invalid
  const byId = new Map(questions.map(q => [q.id, q]))
  const put: [string, DraftAnswers[string]][] = []
  const clear: string[] = []
  for (const [id, value] of Object.entries(changes as Record<string, unknown>)) {
    const q = byId.get(id)
    if (!q) throw invalid
    if (value === null) clear.push(id)
    else if (q.type !== 'open') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= q.options.length) throw invalid
      put.push([id, value])
    } else if (typeof value === 'string') {
      const text = value.replace(/^\s+|\s+$/g, '')
      if (!DRAFT_LETTER.test(text) || chars(text) < 1 || chars(text) > 1200) throw invalid
      put.push([id, text])
    } else {
      const partial = value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1
        ? (value as { partial?: unknown }).partial : undefined
      if (typeof partial !== 'string' || chars(partial) < 1 || chars(partial) > 1200) throw invalid
      put.push([id, { partial }])
    }
  }
  return { put: Object.fromEntries(put), clear }
}

const sameQuestion = (a: Question, b: Question) =>
  a.type === b.type && a.text === b.text && JSON.stringify(a.options) === JSON.stringify(b.options)

// Gönderim, silme ya da soru değişikliğinden sonra eski taslak kalmasın.
function dropDrafts(db: DB, keep: (draft: NonNullable<DB['drafts']>[number]) => boolean) {
  if (db.drafts) db.drafts = db.drafts.filter(keep)
}

export function resetDemo() {
  const records = [localStorage.getItem(KEY), localStorage.getItem(LEGACY_KEY)]
  localStorage.removeItem(LEGACY_KEY)
  localStorage.removeItem(KEY)
  // Bozuk bir medya kaydı açıkça istenen demo sıfırlamasını engellemesin.
  const keys = records.flatMap(raw => (readDemo(raw)?.tasks ?? []).flatMap(task =>
    task?.id && Array.isArray(task.recipients)
      ? task.recipients.flatMap(r => r?.student_id ? [taskKey(task.id, r.student_id)] : []) : []))
  void deleteDemoTaskMedia(keys).catch(() => undefined)
}

// Deneme oyunları sınıf puanı yazmaz. Kapanan son etkinlik yine görünür.
function demoCup(db: DB, grade: 3 | 4): CurrentCup | null {
  const now = Date.now()
  const event = db.assignments
    .filter(a => a.grade === grade && Date.parse(a.opens_at) <= now && matchWinter(a, grade))
    .sort((a, b) => Date.parse(b.opens_at) - Date.parse(a.opens_at) || b.id.localeCompare(a.id))[0]
  if (!event) return null
  return {
    id: event.id, grade, title: 'Bilgi Kupası', maxScore: 6, rows: [],
    opensAt: event.opens_at, closesAt: event.closes_at, open: now < Date.parse(event.closes_at),
  }
}

export const mockApi: Api = {
  mode: 'demo',
  async currentCup(token) {
    const db = load()
    const me = bySession(db, token)
    const cup = demoCup(db, me.grade)
    if (!cup) return null
    const submitted = db.submissions.some(s => s.student_id === me.id && s.assignment_id === cup.id && s.source === 'online')
    cup.entry = !cup.open ? 'closed' : submitted ? 'winter' : 'homework'
    return cup
  },
  async tCurrentCups() {
    const db = teacherDB()
    return ([3, 4] as const).flatMap(grade => demoCup(db, grade) ?? [])
  },
  async social(token, request) {
    const db = load()
    const student = bySession(db, token)
    db.social ??= newSocialStore()
    // Yeni maç için v2 şart. Kota nedeniyle geçiş beklerken eski ücretsiz maç bitirilebilir.
    if (usingLegacyStorage() && (request.action === 'invite' ||
        ('game' in request && db.social.games.some(g => g.id === request.game && g.stake === 2))))
      throw new Error('DEMO_DEPOLAMA')
    const result = demoSocial(db.social, db.students, student, request, id => stars(db, id))
    if (request.action !== 'state') save(db)
    return result
  },
  async activity(token, kind, detail, peerId) {
    const db = load()
    const student = bySession(db, token)
    if (!APP_ACTIVITY_KINDS.has(kind)) throw new Error('ETKINLIK_GECERSIZ')
    const withPeer = kind === 'profile'
    const peer = withPeer && db.students.find(candidate => candidate.id === peerId && candidate.id !== student.id)
    if (withPeer !== (peerId !== undefined)) throw new Error('ETKINLIK_GECERSIZ')
    if (withPeer && !peer) throw new Error('ARKADAS_YOK')
    recordActivity(db, student, kind, appActivityDetail(db, student, kind, detail), 'app', peer || undefined)
    save(db)
  },
  async tActivity(filter) {
    return wait(activityPage(teacherDB(), filter))
  },
  async tActivityStudents() {
    return wait(teacherDB().students.map(({ id, display_name, grade }) => ({ id, display_name, grade })))
  },
  async tCreateTask({ student_ids, title, instruction, kind, closes_at }) {
    const db = teacherDB()
    const ids = [...new Set(student_ids)]
    if (!ids.length || ids.length !== student_ids.length || ids.some(id => !db.students.some(s => s.id === id)) ||
        !title.trim() || title.length > 120 || !instruction.trim() || instruction.length > 4000 ||
        !['photo', 'audio'].includes(kind) || !(Date.parse(closes_at) > Date.now())) throw new Error('GOREV_GECERSIZ')
    db.tasks ??= []
    db.tasks.unshift({
      id: uid() + uid(), title: title.trim(), instruction: instruction.trim(), kind, closes_at,
      recipients: ids.map(student_id => ({ student_id, submitted_at: null, expires_at: null })),
    })
    saveTasks(db)
  },
  async tTasks() {
    expireDemoTaskMedia()
    return teacherDB().tasks ?? []
  },
  async tDeleteTask(id) {
    const db = teacherDB()
    const task = db.tasks?.find(t => t.id === id)
    db.tasks = db.tasks?.filter(t => t.id !== id)
    saveTasks(db)
    if (task) await deleteDemoTaskMedia(task.recipients.map(r => taskKey(id, r.student_id))).catch(() => undefined)
  },
  async tTaskMedia(id, sid) {
    const task = teacherDB().tasks?.find(t => t.id === id)
    const recipient = task?.recipients.find(r => r.student_id === sid)
    if (!task || !recipient?.submitted_at || !(Date.parse(recipient.expires_at ?? '') > Date.now())) throw new Error('MEDYA_YOK')
    const media = await readDemoTaskMedia(taskKey(id, sid))
    const current = teacherDB().tasks?.find(t => t.id === id)?.recipients.find(r => r.student_id === sid)
    if (!media || current?.submitted_at !== recipient.submitted_at || current.expires_at !== recipient.expires_at ||
        !(Date.parse(current.expires_at ?? '') > Date.now())) throw new Error('MEDYA_YOK')
    validateTaskMedia(task.kind, media)
    return media
  },
  async studentTasks(token) {
    expireDemoTaskMedia()
    const db = load()
    const student = bySession(db, token)
    return tasksFor(db, student.id, Date.now())
  },
  async submitTask(token, id, media) {
    const { task, recipient } = taskForSubmit(load(), token, id)
    validateTaskSubmission(task, media)
    const key = taskKey(id, recipient.student_id)
    const expiresAt = Date.now() + 7 * 86400e3
    try {
      await saveDemoTaskMedia(key, { expiresAt, media: Array.isArray(media) ? [...media] : media })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'ConstraintError') throw new Error('ZATEN_GONDERILDI')
      throw new Error('Dosya bu tarayıcıya kaydedilemedi. Depolama alanını kontrol et.')
    }
    try {
      const db = load()
      const current = taskForSubmit(db, token, id).recipient
      current.submitted_at = new Date().toISOString()
      current.expires_at = new Date(expiresAt).toISOString()
      recordActivity(db, bySession(db, token), 'task_submit', task.title)
      saveTasks(db)
    } catch (e) {
      await deleteDemoTaskMedia([key]).catch(() => undefined)
      throw e
    }
  },
  async roster() {
    const db = load()
    return wait({
      className: db.cls.name,
      students: db.students.map((s) => ({ id: s.id, display_name: s.display_name, animal: s.animal, grade: s.grade, equipped: s.equipped ?? {}, has_pin: !!s.pin, gender: s.gender ?? null })),
    })
  },
  async login(_code, studentId, pin) {
    const db = load()
    const st = db.students.find((s) => s.id === studentId)
    if (!st || (_code && _code !== db.cls.code)) throw new Error('PIN_HATALI')
    const now = Date.now()
    const attempts = (db.fails[st.id] ?? []).slice(-5)
    const latest = attempts.at(-1)
    if (attempts.length === 5 && latest !== undefined && latest - attempts[0] <= 600e3 && now - latest < 600e3) {
      recordActivity(db, st, 'login_locked')
      save(db)
      throw new Error('KILITLI')
    }
    const recent = attempts.filter(time => now - time < 600e3)
    db.fails[st.id] = recent
    if (st.pin !== pin) {
      db.fails[st.id] = [...recent, now]
      const locked = recent.length === 4
      recordActivity(db, st, 'login_failed', locked ? 'KILITLI' : 'PIN_HATALI')
      save(db)
      throw new Error(locked ? 'KILITLI' : 'PIN_HATALI')
    }
    recordActivity(db, st, 'login_ok')
    const token = uid() + uid()
    db.sessions[token] = st.id
    save(db)
    return wait(token)
  },
  async studentLogout(token) {
    const db = load()
    const student = db.students.find(candidate => candidate.id === db.sessions[token])
    if (student) recordActivity(db, student, 'logout')
    delete db.sessions[token]
    save(db)
  },
  async home(token) {
    const db = load()
    const student = bySession(db, token)
    const now = Date.now()
    const active = activeFor(db, student.grade, now)
    return wait(homeFor(db, student, active, active ? undefined : nextFor(db, student.grade, now)))
  },
  async submit(token, assignmentId, answers) {
    const db = load()
    const st = bySession(db, token)
    const a = db.assignments.find((x) => x.id === assignmentId)
    if (!a || a.grade !== st.grade) throw new Error('SET_KAPALI')
    const now = Date.now()
    if (now < Date.parse(a.opens_at) || now >= Date.parse(a.closes_at)) throw new Error('SET_KAPALI')
    if (db.submissions.some((x) => x.assignment_id === a.id && x.student_id === st.id)) throw new Error('ZATEN_GONDERILDI')
    // Defter yalnız submitWorkbook ile gönderilir.
    if (hasOpenQuestion(a.questions)) throw new Error('CEVAP_GECERSIZ')
    // Sunu1'in bütün cevapları şık indeksi; defterdeki şık doğrulaması aynı sınırları uygular.
    if (reviewItems(a.grade, a.questions)) workbookAnswers(a, answers)
    const r = gradeAssignment(a, answers)
    db.submissions.push({ assignment_id: a.id, student_id: st.id, answers, correct: r.correct, total: r.total, stars_earned: r.stars_earned, source: 'online', created_at: new Date().toISOString() })
    dropDrafts(db, d => d.assignment_id !== a.id || d.student_id !== st.id)
    recordActivity(db, st, 'submission', a.title)
    save(db)
    return wait(r)
  },
  async readWorkbook(token, assignmentId) {
    const db = load()
    const a = openWorkbook(db, bySession(db, token), assignmentId)
    return wait(workbookHtml(a)!)
  },
  async submitWorkbook(token, assignmentId, answers) {
    const db = load()
    const st = bySession(db, token)
    const a = openWorkbook(db, st, assignmentId)
    if (db.submissions.some((x) => x.assignment_id === a.id && x.student_id === st.id)) throw new Error('ZATEN_GONDERILDI')
    const clean = workbookAnswers(a, answers)
    const r = gradeWorkbook(a, clean)
    db.submissions.push({ assignment_id: a.id, student_id: st.id, answers: clean, correct: r.correct, total: r.total, stars_earned: r.stars_earned, source: 'online', created_at: new Date().toISOString() })
    dropDrafts(db, d => d.assignment_id !== a.id || d.student_id !== st.id)
    recordActivity(db, st, 'submission', a.title)
    save(db)
    return wait(r)
  },
  async saveProgress(token, assignmentId, changes) {
    const db = load()
    const st = bySession(db, token)
    const a = db.assignments.find((x) => x.id === assignmentId)
    const now = Date.now()
    if (!a || a.grade !== st.grade || now < Date.parse(a.opens_at) || now > Date.parse(a.closes_at)) throw new Error('SET_KAPALI')
    if (db.submissions.some((x) => x.assignment_id === a.id && x.student_id === st.id)) throw new Error('ZATEN_GONDERILDI')
    const { put, clear } = progressChanges(a.questions, changes)
    db.drafts ??= []
    const current = db.drafts.find(d => d.assignment_id === a.id && d.student_id === st.id)
    const old = current?.answers ?? {}
    if (!Object.keys(put).length && !clear.some(id => Object.hasOwn(old, id))) return wait(undefined)
    // Soru başına birleştir: başka cihazın kaydettiği diğer sorular korunur.
    const answers: DraftAnswers = Object.fromEntries([...Object.entries(old).filter(([id]) => !clear.includes(id)), ...Object.entries(put)])
    dropDrafts(db, d => d !== current)
    if (Object.keys(answers).length) db.drafts.push({ assignment_id: a.id, student_id: st.id, answers, updated_at: new Date().toISOString() })
    save(db) // kota dolduysa kaydedilmiş gibi görünmesin
    return wait(undefined)
  },
  async reviewRound(token, assignmentId, picks) {
    const db = load()
    const st = bySession(db, token)
    const a = db.assignments.find((x) => x.id === assignmentId)
    const now = Date.now()
    if (!a || a.grade !== st.grade || now < Date.parse(a.opens_at) || now > Date.parse(a.closes_at)) throw new Error('SET_KAPALI')
    if (!reviewItems(a.grade, a.questions)) throw new Error('OYUN_YOK')
    const done = (sid: string) => db.submissions.some((x) => x.assignment_id === a.id && x.student_id === sid)
    if (!done(st.id)) throw new Error('TESLIM_YOK')
    if (!Array.isArray(picks) || picks.length !== REVIEW_KEY.length || !Array.from(picks).every(p => p === 0 || p === 1 || p === 2)) throw new Error('CEVAP_GECERSIZ')
    const score = picks.filter((p, i) => p === REVIEW_KEY[i]).length
    db.reviewScores ??= []
    const mine = db.reviewScores.find(r => r.assignment_id === a.id && r.student_id === st.id)
    if (!mine) db.reviewScores.push({ assignment_id: a.id, student_id: st.id, best_score: score })
    else if (score > mine.best_score) mine.best_score = score
    save(db) // kaydedilemezse başarı yanıtı verme
    const rows = db.reviewScores.flatMap(r => {
      const s = db.students.find(x => x.id === r.student_id)
      return r.assignment_id === a.id && s && s.grade === a.grade && done(s.id) ? [{ s, score: r.best_score }] : []
    }).sort((x, y) => y.score - x.score || x.s.display_name.localeCompare(y.s.display_name, 'tr') || x.s.id.localeCompare(y.s.id))
    return wait(rows.map(({ s, score }) => ({
      rank: 1 + rows.filter(o => o.score > score).length, score, mine: s.id === st.id,
      display_name: s.display_name, animal: s.animal, equipped: s.equipped, gender: s.gender ?? null, seed: s.id,
    })))
  },
  async buy(token, itemId, expectedPrice) {
    const db = load()
    const st = bySession(db, token)
    const item = CATALOG.get(itemId)
    if (!item) throw new Error('YOK')
    if (db.purchases.some((p) => p.student_id === st.id && p.item_id === itemId)) return wait(undefined)
    if (expectedPrice !== item.price) throw new Error('FIYAT_DEGISTI')
    if (stars(db, st.id) < item.price) throw new Error('YETERSIZ_YILDIZ')
    db.purchases.push({ student_id: st.id, item_id: itemId, price_paid: item.price })
    recordActivity(db, st, 'buy', item.name)
    save(db)
    return wait(undefined)
  },
  async equip(token, slot, itemId) {
    const db = load()
    const st = bySession(db, token)
    if (!SHOP_ITEMS.some((item) => item.slot === slot)) throw new Error('YUVA_GECERSIZ')
    const previous = st.equipped[slot]
    if (itemId) {
      if (!canEquip(db, st.id, slot, itemId)) throw new Error('ESYA_TAKILAMAZ')
      st.equipped = { ...st.equipped, [slot]: itemId }
    } else {
      const { [slot]: _removed, ...equipped } = st.equipped
      st.equipped = equipped
    }
    if (previous !== (itemId ?? undefined)) {
      if (previous) recordActivity(db, st, 'unequip', CATALOG.get(previous)?.name ?? null)
      if (itemId) recordActivity(db, st, 'equip', CATALOG.get(itemId)?.name ?? null)
    }
    save(db)
    return wait(undefined)
  },
  async equipTogether(token, slot, itemId, clear, expected) {
    const db = load()
    const st = bySession(db, token)
    const equipped = equippedTogether(st, slot, itemId, clear, expected, canEquip(db, st.id, slot, itemId))
    for (const part of clear) {
      const previous = st.equipped[part]
      if (previous) recordActivity(db, st, 'unequip', CATALOG.get(previous)?.name ?? null)
    }
    if (st.equipped[slot] !== itemId) {
      const previous = st.equipped[slot]
      if (previous) recordActivity(db, st, 'unequip', CATALOG.get(previous)?.name ?? null)
      recordActivity(db, st, 'equip', CATALOG.get(itemId)?.name ?? null)
    }
    st.equipped = equipped
    save(db)
    return wait(undefined)
  },
  async setGender(token, gender) {
    const db = load()
    const st = bySession(db, token)
    if (gender !== 'kiz' && gender !== 'erkek') throw new Error('CINSIYET_GECERSIZ')
    if (st.gender !== gender) recordActivity(db, st, 'gender', gender === 'kiz' ? 'Kız' : 'Erkek')
    st.gender = gender // takılı eşyalar ve alımlar olduğu gibi kalır
    save(db)
    return wait(undefined)
  },
  async shop() {
    return wait(SHOP_ITEMS)
  },

  async teacherLogin() {
    const db = load(); db.teacher = true; save(db)
    for (const notify of teacherSessions) notify('demo')
  },
  async teacherLogout() {
    const db = load(); db.teacher = false; save(db)
    for (const notify of teacherSessions) notify(null)
  },
  async teacherIsIn() {
    return load().teacher
  },
  onTeacherSessionChange(notify) {
    const sync = () => notify(load(false).teacher ? 'demo' : null)
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === KEY || event.key === null ||
          (event.key === LEGACY_KEY && localStorage.getItem(KEY) === null))) sync()
    }
    teacherSessions.add(notify)
    window.addEventListener('storage', onStorage)
    sync()
    return () => {
      teacherSessions.delete(notify)
      window.removeEventListener('storage', onStorage)
    }
  },
  async tClass() {
    return wait(load().cls)
  },
  async tSaveClass(c) {
    const db = load(); db.cls = { ...db.cls, ...c }; save(db)
  },
  async tTestProfiles() { teacherDB(false); return [] },
  async tTestLogin() { throw new Error('YETKISIZ') },
  async tStudents() {
    // Denemeden listeye geri dönmek eski hareketleri değiştirmemeli.
    const db = load(false)
    return wait(db.students.map((s) => ({ id: s.id, display_name: s.display_name, animal: s.animal, grade: s.grade, pin: s.pin, stars: stars(db, s.id), gender: s.gender ?? null })))
  },
  async tPreview(studentId) {
    const db = teacherDB(false)
    const student = db.students.find(candidate => candidate.id === studentId)
    if (!student) throw new Error('YETKISIZ')
    const now = Date.now()
    const active = activeFor(db, student.grade, now)
    const next = active ? undefined : nextFor(db, student.grade, now)
    return {
      home: homeFor(db, student, active, next),
      tasks: tasksFor(db, studentId, now),
      practice: active ?? next ?? null,
    }
  },
  async tAddStudent(s) {
    const db = load()
    const student = { ...s, animal: 'none', id: uid(), pin: newPin(db.students), stars_bonus: 0, equipped: {} }
    db.students.push(student)
    recordActivity(db, student, 'teacher_update', 'Hesap oluşturuldu')
    save(db)
  },
  async tSetGender(id, gender) {
    const db = load()
    const st = db.students.find((s) => s.id === id)
    if (st && st.gender !== gender) {
      st.gender = gender
      recordActivity(db, st, 'gender', gender === 'kiz' ? 'Kız' : gender === 'erkek' ? 'Erkek' : null)
    }
    save(db)
  },
  async tDeleteStudent(id) {
    const db = load()
    const student = db.students.find(s => s.id === id)
    if (student) recordActivity(db, student, 'teacher_update', 'Hesap silindi')
    db.students = db.students.filter((s) => s.id !== id)
    db.submissions = db.submissions.filter((s) => s.student_id !== id)
    db.races = db.races?.filter(r => r.id !== id)
    db.reviewScores = db.reviewScores?.filter(r => r.student_id !== id)
    if (db.social) db.social.games = db.social.games.filter(g => g.host !== id && g.guest !== id)
    db.purchases = db.purchases.filter((p) => p.student_id !== id)
    dropDrafts(db, d => d.student_id !== id)
    const keys = []
    for (const task of db.tasks ?? []) {
      if (!task.recipients.some(recipient => recipient.student_id === id)) continue
      task.recipients = task.recipients.filter(recipient => recipient.student_id !== id)
      keys.push(taskKey(task.id, id))
    }
    save(db)
    await deleteDemoTaskMedia(keys).catch(() => undefined)
  },
  async tResetPin(id) {
    const db = load()
    const st = db.students.find((s) => s.id === id)
    if (st) {
      st.pin = newPin(db.students)
      db.fails[id] = []
      recordActivity(db, st, 'pin_reset')
    }
    for (const [t, sid] of Object.entries(db.sessions)) if (sid === id) delete db.sessions[t]
    save(db)
  },
  async tAssignments() {
    return wait([...load().assignments].sort((a, b) => Date.parse(b.opens_at) - Date.parse(a.opens_at)))
  },
  async tSaveAssignment(a) {
    const db = load()
    const before = a.id ? db.assignments.find((x) => x.id === a.id) : undefined
    if (before) {
      // 0043 tetikleyicisiyle aynı: yalnız türü, metni ve şıkları aynı kalan soruların taslağı kalır.
      const keep = before.grade === a.grade
        ? new Set(a.questions.filter(q => before.questions.some(o => o.id === q.id && sameQuestion(o, q))).map(q => q.id))
        : new Set<string>()
      for (const d of db.drafts ?? []) {
        if (d.assignment_id === before.id) d.answers = Object.fromEntries(Object.entries(d.answers).filter(([id]) => keep.has(id)))
      }
      dropDrafts(db, d => Object.keys(d.answers).length > 0)
    }
    if (a.id) db.assignments = db.assignments.map((x) => (x.id === a.id ? { ...(a as TAssignment) } : x))
    else db.assignments.push({ ...a, id: uid() })
    save(db)
  },
  async tDeleteAssignment(id) {
    const db = load()
    db.assignments = db.assignments.filter((a) => a.id !== id)
    db.submissions = db.submissions.filter((s) => s.assignment_id !== id)
    db.reviewScores = db.reviewScores?.filter(r => r.assignment_id !== id)
    dropDrafts(db, d => d.assignment_id !== id)
    save(db)
  },
  async tSubmissions(assignmentId) {
    return wait(load().submissions.filter((s) => s.assignment_id === assignmentId))
  },
  async tAddPaper(assignmentId, studentId, correct) {
    const db = load()
    const a = db.assignments.find((x) => x.id === assignmentId)
    const st = db.students.find(student => student.id === studentId)
    if (!a || !st) return
    if (db.submissions.some((x) => x.assignment_id === assignmentId && x.student_id === studentId)) throw new Error('ZATEN_GONDERILDI')
    const c = Math.max(0, Math.min(correct, a.questions.length))
    db.submissions.push({ assignment_id: assignmentId, student_id: studentId, answers: {}, correct: c, total: a.questions.length, stars_earned: 10 + c, source: 'kagit', created_at: new Date().toISOString() })
    dropDrafts(db, d => d.assignment_id !== assignmentId || d.student_id !== studentId)
    recordActivity(db, st, 'submission', a.title + ' (kâğıt)')
    save(db)
  },
  async tProgress(assignmentId) {
    const db = teacherDB(false)
    const a = db.assignments.find((x) => x.id === assignmentId)
    if (!a) throw new Error('YETKISIZ')
    const students = db.students.filter(s => s.grade === a.grade)
      .sort((l, r) => l.display_name.localeCompare(r.display_name, 'tr') || l.id.localeCompare(r.id))
    return wait(students.flatMap(s => {
      const d = db.drafts?.find(x => x.assignment_id === a.id && x.student_id === s.id)
      return d && !db.submissions.some(x => x.assignment_id === a.id && x.student_id === s.id)
        ? [{ student_id: s.id, answers: structuredClone(d.answers), updated_at: d.updated_at }] : []
    }))
  },
}

// Demo tek bir tarayıcı kaydıdır. İki sekme aynı yıldızları harcamasın,
// etkinlik veya alışveriş kaydı biten maçı geri almasın. Abonelik eşzamanlıdır.
for (const name of Object.keys(mockApi) as (keyof Api)[]) {
  if (name === 'mode' || name === 'onTeacherSessionChange') continue
  const run = mockApi[name] as (...args: unknown[]) => Promise<unknown>
  Object.assign(mockApi, {
    [name]: (...args: unknown[]) => {
      const locks = typeof window !== 'undefined' && window.navigator?.locks
      return locks ? locks.request(KEY, () => run(...args)) : run(...args)
    },
  })
}

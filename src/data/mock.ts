// Demo modu: Supabase bağlanana kadar her şey bu tarayıcının localStorage'ında.
// Kurallar SOZLESME.md ile aynı (puanlama, yıldız, kilit), böylece canlıya geçince davranış değişmez.
import { SHOP_ITEMS } from './shopItems'
import { RABBIT_CRADLE } from '../avatar/catalog'
import { NEWLY_PRICED } from '../avatar/repriced'
import { equipConflicts } from '../student/shopTrial'
import { deleteDemoTaskMedia, expireDemoTaskMedia, readDemoTaskMedia, saveDemoTaskMedia } from './demoTaskMedia'
import { addMessage, conversation, countUnread, liveMessages, markRead, type DemoMessage } from './demoMessages'
import { APP_ACTIVITY_KINDS, type ActivityEvent } from './activity'
import { activityPage, expiredMessageEvents, recentEvents, recordActivity } from './demoActivity'
import type { Api, Equipped, Slot, TeacherTask, Question, StudentHome, SubmitResult, TAssignment, TClass, TStudent, TSubmission } from './types'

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
  messages?: DemoMessage[]
  events?: ActivityEvent[]
  immediateMessages?: boolean
}

const KEY = 'odevrotasi_demo_v1'
const teacherSessions = new Set<(teacherId: string | null) => void>()
const CATALOG = new Map(SHOP_ITEMS.map((item) => [item.id, item]))
const CONFLICT_SLOTS = new Set<Slot>(['clothes', 'pose', 'held'])
const uid = () => Math.random().toString(36).slice(2, 10)

function seed(): DB {
  const now = Date.now()
  const opens = new Date(now - 3600e3).toISOString()
  const closes = new Date(now + 5 * 86400e3).toISOString()
  const s = (display_name: string, animal: string, grade: 3 | 4, equipped: Equipped = {}) => ({
    id: uid(), display_name, animal, grade, pin: null, stars_bonus: 0, equipped, gender: null,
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
      s('Ayşe', '🐰', 4, RABBIT_CRADLE), s('Emir', '🐯', 4), s('Defne', '🐨', 4), s('Ömer', '🐸', 4), s('Nehir', '🐵', 4),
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
    immediateMessages: true,
  }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const db: DB = JSON.parse(raw)
      // Yalnız kayıtta gerçekten takılmış olanları koru. Görsel varsayılanlar satın alma sayılmaz.
      for (const student of db.students) {
        for (const [slot, item] of Object.entries(student.equipped ?? {})) {
          if (item && NEWLY_PRICED[item] && CATALOG.get(item)?.slot === slot &&
              !db.purchases.some(p => p.student_id === student.id && p.item_id === item)) {
            db.purchases.push({ student_id: student.id, item_id: item, price_paid: 0 })
          }
        }
      }
      const now = Date.now()
      const messages = liveMessages(db.messages, now)
      const events = recentEvents(db.events)
      if ((!db.immediateMessages && messages.some(m => m.status === 'pending')) ||
          messages.length !== (db.messages?.length ?? 0) ||
          events.length !== (db.events?.length ?? 0)) {
        if (!db.immediateMessages) {
          const students = new Set(db.students.map(student => student.id))
          const active = new Set(db.students.filter(student => student.pin != null).map(student => student.id))
          for (const m of messages) {
            if (m.status === 'pending' && students.has(m.sender_id) && active.has(m.recipient_id)) {
              m.status = 'approved'
              m.delivered_at = now
            }
          }
          db.immediateMessages = true
        }
        db.events = [...events, ...expiredMessageEvents(db, now)]
        db.messages = messages
        save(db)
      }
      return db
    }
  } catch { /* boş */ }
  const db = seed()
  save(db)
  return db
}
function save(db: DB) {
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* boş */ }
}

const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120))

function stars(db: DB, sid: string) {
  const st = db.students.find((x) => x.id === sid)!
  const earned = db.submissions.filter((x) => x.student_id === sid).reduce((a, b) => a + b.stars_earned, 0)
  const spent = db.purchases.filter((p) => p.student_id === sid)
    .reduce((a, p) => a + (p.price_paid ?? (NEWLY_PRICED[p.item_id] ? 0 : CATALOG.get(p.item_id)?.price ?? 0)), 0)
  return earned + st.stars_bonus - spent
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

function grade(a: TAssignment, answers: Record<string, number>): SubmitResult {
  const items = a.questions.map((q) => {
    const given = answers[q.id] ?? null
    return { id: q.id, given, answer: q.answer!, ok: given === q.answer, explanation: q.explanation }
  })
  const correct = items.filter((i) => i.ok).length
  return { correct, total: items.length, stars_earned: 10 + correct, items }
}

function activeFor(db: DB, g: number) {
  const now = Date.now()
  return db.assignments
    .filter((a) => a.grade === g && Date.parse(a.opens_at) <= now && now < Date.parse(a.closes_at))
    .sort((a, b) => Date.parse(b.opens_at) - Date.parse(a.opens_at))[0]
}

const taskKey = (id: string, sid: string) => KEY + '_task_' + id + '_' + sid

function teacherDB() {
  const db = load()
  if (!db.teacher) throw new Error('YETKISIZ')
  return db
}

function saveTasks(db: DB) {
  // Dosya kaydından sonra kota hatası olursa teslim edilmiş gibi gösterme.
  localStorage.setItem(KEY, JSON.stringify(db))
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

function validateTaskMedia(kind: TeacherTask['kind'], media: string) {
  const invalid = new Error('MEDYA_GECERSIZ')
  if (media.length > 1398359) throw invalid
  const pattern = kind === 'photo' ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/
    : /^data:audio\/(?:webm|ogg|mp4|wav|mpeg|aac)(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,([A-Za-z0-9+/]+={0,2})$/
  const encoded = pattern.exec(media)?.[1]
  if (!encoded || encoded.length % 4) throw invalid
  let bytes: string
  try { bytes = atob(encoded) } catch { throw invalid }
  if (!bytes.length || bytes.length > 1048576 ||
      (kind === 'photo' && (!bytes.startsWith('\xff\xd8') || !bytes.endsWith('\xff\xd9')))) throw invalid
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

function withPeer(db: DB, token: string, peerId: string) {
  const student = bySession(db, token)
  const peer = db.students.find((s) => s.id === peerId)
  if (peerId === student.id || !peer) throw new Error('ARKADAS_YOK')
  if (peer.pin === null) throw new Error('ARKADAS_HAZIR_DEGIL')
  return student
}

export function resetDemo() {
  const { tasks } = load()
  const keys = (tasks ?? []).flatMap(task => task.recipients.map(recipient => taskKey(task.id, recipient.student_id)))
  void deleteDemoTaskMedia(keys).catch(() => undefined)
  localStorage.removeItem(KEY)
}

export const mockApi: Api = {
  mode: 'demo',
  async messageCounts(token) {
    const db = load()
    return wait(countUnread(liveMessages(db.messages), bySession(db, token).id))
  },
  async messages(token, peerId) {
    const db = load()
    return wait(conversation(liveMessages(db.messages), withPeer(db, token, peerId).id, peerId))
  },
  async sendMessage(token, peerId, input) {
    const db = load()
    const student = withPeer(db, token, peerId)
    db.messages = liveMessages(db.messages)
    const sent = addMessage(db.messages, student.id, peerId, input, uid() + uid())
    localStorage.setItem(KEY, JSON.stringify(db)) // kota dolduysa gönderilmiş gibi görünmesin
    return wait(sent)
  },
  async readMessages(token, peerId, ids) {
    const db = load()
    markRead(liveMessages(db.messages), bySession(db, token).id, peerId, ids)
    save(db)
  },
  async activity(token, kind, detail, peerId) {
    const db = load()
    const student = bySession(db, token)
    if (!APP_ACTIVITY_KINDS.has(kind)) throw new Error('ETKINLIK_GECERSIZ')
    const withPeer = kind === 'conversation' || kind === 'profile'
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
    const recipient = teacherDB().tasks?.find(t => t.id === id)?.recipients.find(r => r.student_id === sid)
    if (!recipient?.expires_at || Date.parse(recipient.expires_at) <= Date.now()) throw new Error('MEDYA_YOK')
    const media = await readDemoTaskMedia(taskKey(id, sid))
    if (!media) throw new Error('MEDYA_YOK')
    return media
  },
  async studentTasks(token) {
    expireDemoTaskMedia()
    const db = load()
    const student = bySession(db, token)
    return (db.tasks ?? []).flatMap(({ recipients, ...task }) => {
      const r = recipients.find(r => r.student_id === student.id)
      return r && Date.parse(task.closes_at) > Date.now() ? [{ ...task, submitted_at: r.submitted_at }] : []
    }).sort((a, b) => Number(!!a.submitted_at) - Number(!!b.submitted_at))
  },
  async submitTask(token, id, media) {
    const { task, recipient } = taskForSubmit(load(), token, id)
    validateTaskMedia(task.kind, media)
    const key = taskKey(id, recipient.student_id)
    const expiresAt = Date.now() + 7 * 86400e3
    try {
      await saveDemoTaskMedia(key, { expiresAt, media })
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
    const first = st.pin === null
    if (!/^\d{4}$/.test(pin) || (!first && st.pin !== pin)) {
      db.fails[st.id] = [...recent, now]
      const locked = recent.length === 4
      recordActivity(db, st, 'login_failed', locked ? 'KILITLI' : 'PIN_HATALI')
      save(db)
      throw new Error(locked ? 'KILITLI' : 'PIN_HATALI')
    }
    if (first) st.pin = pin
    recordActivity(db, st, first ? 'login_first' : 'login_ok')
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
    const st = bySession(db, token)
    const a = activeFor(db, st.grade)
    const sub = a && db.submissions.find((x) => x.assignment_id === a.id && x.student_id === st.id)
    const home: StudentHome = {
      me: { id: st.id, display_name: st.display_name, animal: st.animal, grade: st.grade, stars: stars(db, st.id), equipped: st.equipped, gender: st.gender ?? null },
      owned: db.purchases.filter((p) => p.student_id === st.id).map((p) => p.item_id),
      assignment: a ? { id: a.id, title: a.title, closes_at: a.closes_at, questions: a.questions.map(({ answer: _a, explanation: _e, ...q }) => q) } : null,
      my_result: sub && a
        ? sub.source === 'kagit'
          ? { correct: sub.correct, total: sub.total, stars_earned: sub.stars_earned, items: [] }
          : grade(a, sub.answers)
        : null,
      // student_home ile aynı sözleşme. Açık ödev my_result içindedir.
      past: db.submissions.filter((x) => x.student_id === st.id && x.assignment_id !== a?.id).map((x) => ({
        title: db.assignments.find((a2) => a2.id === x.assignment_id)?.title ?? '?',
        correct: x.correct, total: x.total, stars_earned: x.stars_earned, created_at: x.created_at,
      })),
      classmates: db.students.filter((s) => s.id !== st.id).map((s) => ({ id: s.id, display_name: s.display_name, animal: s.animal, equipped: s.equipped, gender: s.gender ?? null })),
      goal: {
        target: db.cls.goal_target,
        reward: db.cls.goal_reward,
        current: db.submissions.reduce((acc, x) => acc + x.stars_earned, 0) + db.students.reduce((acc, s) => acc + s.stars_bonus, 0),
      },
    }
    if (sub && home.my_result) home.my_result.stars_earned = sub.stars_earned
    if (!a) {
      const now = Date.now()
      const next = db.assignments
        .filter((item) => item.grade === st.grade && Date.parse(item.opens_at) > now)
        .sort((left, right) => Date.parse(left.opens_at) - Date.parse(right.opens_at))[0]
      home.next_opens_at = next?.opens_at ?? null
      if (next) {
        // 0033 ile aynı standart haftalık başlık. Serbest başlığı açılıştan önce çıkarma.
        const match = /^[A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* ve [A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* [0-9]{2}\.[0-9]{2}\.[0-9]{2}–[0-9]{2}\.[0-9]{2}\.[0-9]{2} ([^\s/](?:[^/\r\n]*[^\s/])?) \/ ([^\s/](?:[^/\r\n]*[^\s/])?)$/.exec(next.title)
        if (match && match[0] === next.title) home.next_topics = match.slice(1)
      }
    }
    return wait(home)
  },
  async submit(token, assignmentId, answers) {
    const db = load()
    const st = bySession(db, token)
    const a = db.assignments.find((x) => x.id === assignmentId)
    if (!a || a.grade !== st.grade) throw new Error('SET_KAPALI')
    const now = Date.now()
    if (now < Date.parse(a.opens_at) || now >= Date.parse(a.closes_at)) throw new Error('SET_KAPALI')
    if (db.submissions.some((x) => x.assignment_id === a.id && x.student_id === st.id)) throw new Error('ZATEN_GONDERILDI')
    const r = grade(a, answers)
    db.submissions.push({ assignment_id: a.id, student_id: st.id, answers, correct: r.correct, total: r.total, stars_earned: r.stars_earned, source: 'online', created_at: new Date().toISOString() })
    recordActivity(db, st, 'submission', a.title)
    save(db)
    return wait(r)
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
    if (!CONFLICT_SLOTS.has(slot)) throw new Error('YUVA_GECERSIZ')
    if (expected === null || typeof expected !== 'object' || Array.isArray(expected) ||
      Object.keys(expected).length !== Object.keys(st.equipped).length ||
      Object.entries(expected).some(([part, id]) => !Object.hasOwn(st.equipped, part) || st.equipped[part as Slot] !== id)) {
      throw new Error('GORUNUM_DEGISTI')
    }
    if (!canEquip(db, st.id, slot, itemId)) throw new Error('ESYA_TAKILAMAZ')
    const conflicts = equipConflicts(st.animal, st.equipped, slot, itemId)
    if (!Array.isArray(clear) || clear.length === 0 || clear.length !== conflicts.length ||
      new Set(clear).size !== clear.length ||
      clear.some((part) => !CONFLICT_SLOTS.has(part) || part === slot || !conflicts.includes(part))) {
      throw new Error('BIRLIKTE_GECERSIZ')
    }
    const equipped = { ...st.equipped, [slot]: itemId }
    for (const part of clear) {
      const previous = equipped[part]
      if (previous) recordActivity(db, st, 'unequip', CATALOG.get(previous)?.name ?? null)
      delete equipped[part]
    }
    if (st.equipped[slot] !== itemId) {
      const previous = st.equipped[slot]
      if (previous) recordActivity(db, st, 'unequip', CATALOG.get(previous)?.name ?? null)
      recordActivity(db, st, 'equip', CATALOG.get(itemId)?.name ?? null)
    }
    st.equipped = equipped
    localStorage.setItem(KEY, JSON.stringify(db))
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
    const sync = () => notify(load().teacher ? 'demo' : null)
    const onStorage = (event: StorageEvent) => {
      if ((event.key === KEY || event.key === null) && event.storageArea === localStorage) sync()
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
  async tStudents() {
    const db = load()
    return wait(db.students.map((s) => ({ id: s.id, display_name: s.display_name, animal: s.animal, grade: s.grade, pin: s.pin, stars: stars(db, s.id), gender: s.gender ?? null })))
  },
  async tAddStudent(s) {
    const db = load()
    const student = { ...s, id: uid(), pin: null, stars_bonus: 0, equipped: {} }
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
    db.purchases = db.purchases.filter((p) => p.student_id !== id)
    db.messages = db.messages?.filter((m) => m.sender_id !== id && m.recipient_id !== id)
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
      const hasHistory = liveMessages(db.messages).some((m) => m.sender_id === id || m.recipient_id === id)
      let next: string | null = null
      if (hasHistory) {
        do { next = (crypto.getRandomValues(new Uint32Array(1))[0] % 10000).toString().padStart(4, '0') } while (next === st.pin)
      }
      st.pin = next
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
    if (a.id) db.assignments = db.assignments.map((x) => (x.id === a.id ? { ...(a as TAssignment) } : x))
    else db.assignments.push({ ...a, id: uid() })
    save(db)
  },
  async tDeleteAssignment(id) {
    const db = load()
    db.assignments = db.assignments.filter((a) => a.id !== id)
    db.submissions = db.submissions.filter((s) => s.assignment_id !== id)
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
    recordActivity(db, st, 'submission', a.title + ' (kâğıt)')
    save(db)
  },
}

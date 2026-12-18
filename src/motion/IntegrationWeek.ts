import type { Question, StudentHome, TAssignment } from '../data/types'
import type { DraftStore } from '../student/previewContext'

type Assignment = NonNullable<StudentHome['assignment']>
export type MotionGrade = 3 | 4
type Cue = { text: string; options: readonly string[] }
type WeekMatch = { grade: MotionGrade; optionOrder: number[][] }

const opensAt = Date.parse('2026-12-18T17:00:00+03:00')
const closesAt = Date.parse('2026-12-21T09:00:00+03:00')
const weeks: Record<MotionGrade, { title: string; questions: Cue[] }> = {
  3: {
    title: "Matematik ve Türkçe 18.12.26–21.12.26 Saat okuma / Büyük harflerin kullanımı",
    questions: [
      {
        text: "Matematik · Sabah akrep 8’in, yelkovan 12’nin üzerinde. Saat kaç?",
        options: [
          "08.30",
          "08.00",
          "12.00",
        ],
      },
      {
        text: "Matematik · Sabahki kukla gösterisi başladığında yelkovan 6’da, akrep 10 ile 11’in tam ortasında. Bilette hangi saat yazmalı?",
        options: [
          "10.30",
          "10.15",
          "11.30",
        ],
      },
      {
        text: "Matematik · Servis sabah yediyi çeyrek geçe geliyor. Bu saat dijital saatte nasıl görünür?",
        options: [
          "07.45",
          "07.30",
          "07.15",
        ],
      },
      {
        text: "Matematik · Duvar saati 09.45’i gösteriyor. Efe bu saati nasıl okumalı?",
        options: [
          "Dokuzu çeyrek geçiyor.",
          "Ona çeyrek var.",
          "Dokuza çeyrek var.",
        ],
      },
      {
        text: "Matematik · Nehir, 06.15’i göstermek için oyuncak saatin iki ibresini de ayarlayacak. İbreler nerede olmalı?",
        options: [
          "Akrep 6’yı biraz geçmiş, yelkovan 3’te.",
          "Akrep 6’ya yaklaşmış, yelkovan 9’da.",
          "Akrep 6 ile 7’nin ortasında, yelkovan 6’da.",
        ],
      },
      {
        text: "Türkçe · “Yağmur dindi. bahçede iki serçe belirdi.” Hangi sözcüğün ilk harfi büyük olmalı?",
        options: [
          "iki",
          "serçe",
          "bahçede",
        ],
      },
      {
        text: "Türkçe · Hangi cümlede kişi adları doğru yazılmıştır?",
        options: [
          "Öyküyü elif ile Can okudu.",
          "Öyküyü Elif ile Can okudu.",
          "Öyküyü Elif ile can okudu.",
        ],
      },
      {
        text: "Türkçe · “Teyzem türkiye’nin başkenti ankara’da yaşıyor.” Hangi iki sözcüğün ilk harfi düzeltilmeli?",
        options: [
          "türkiye’nin ve ankara’da",
          "türkiye’nin ve başkenti",
          "başkenti ve ankara’da",
        ],
      },
      {
        text: "Türkçe · Hangi cümlede büyük harfler doğru kullanılmıştır?",
        options: [
          "Mina ile Ben bahçeye bir fidan diktik.",
          "Mina ile ben bahçeye bir fidan diktik.",
          "Mina ile ben bahçeye bir Fidan diktik.",
        ],
      },
      {
        text: "Türkçe · Okulun dergisinin adı “Meraklı Kalem”. Panoya hangi duyuru asılmalı?",
        options: [
          "Bugün Meraklı kalem dergisi çıktı.",
          "Bugün Meraklı Kalem Dergisi çıktı.",
          "Bugün Meraklı Kalem dergisi çıktı.",
        ],
      },
    ],
  },
  4: {
    title: "Matematik ve Türkçe 18.12.26–21.12.26 Alt alta çarpma / Atasözleri",
    questions: [
      {
        text: "Matematik · 32 × 3 işleminde 32’yi üst satıra yazdın. Alttaki 3’ü nereye yazmalısın?",
        options: [
          "Onlar basamağındaki 3’ün altına",
          "Birler basamağındaki 2’nin altına",
          "İki rakamın arasına",
        ],
      },
      {
        text: "Matematik · 21 × 4 işlemini alt alta yap. Çarpım kaçtır?",
        options: [
          "24",
          "81",
          "84",
        ],
      },
      {
        text: "Matematik · 46 × 3 işleminde 6 ile 3’ü çarptın. Bulduğun sayıyı nasıl kullanırsın?",
        options: [
          "8 yazıp 1 onluk elde tutarım.",
          "1 yazıp 8 onluk elde tutarım.",
          "8 yazıp elde tutmadan devam ederim.",
        ],
      },
      {
        text: "Matematik · Bora, 27 × 3 işleminde 7 ile 3’ü çarpıp 1 yazdı. Sonra 2 ile 3’ü çarpıp sonucu 61 buldu. Neyi unuttu?",
        options: [
          "Birler basamağına 7 yazmayı",
          "Eldeki 2 onluğu 6 onluğa eklemeyi",
          "6 onluktan 2 onluk çıkarmayı",
        ],
      },
      {
        text: "Matematik · 58 × 4 işlemini alt alta yap. Sonucunu kontrol et. Çarpım kaçtır?",
        options: [
          "202",
          "223",
          "232",
        ],
      },
      {
        text: "Türkçe · Ela, eski bir gömleğin düğmelerini sakladı. Kuklasına göz yapmak için o düğmeleri kullandı. “Sakla samanı, gelir zamanı.” sözü neyi anlatıyor?",
        options: [
          "Her işe başlamadan önce bir plan yapmalıyız.",
          "Bir işi başarmak için sabırla çalışmalıyız.",
          "Bugün gereksiz görünen bir şey ileride işe yarayabilir.",
        ],
      },
      {
        text: "Türkçe · Mert, bir an önce uçurmak için uçurtmasının çıtalarını ölçmeden kesti. Çıtalar eşit olmayınca baştan yapmak zorunda kaldı. Hangi söz uyar?",
        options: [
          "Acele işe şeytan karışır.",
          "Damlaya damlaya göl olur.",
          "Komşu komşunun külüne muhtaçtır.",
        ],
      },
      {
        text: "Türkçe · Hangi olay “Damlaya damlaya göl olur.” atasözünün anlamına uygundur?",
        options: [
          "Aras kaybettiği bilyeyi koltuğun altında buldu.",
          "Her gün iki sayfa yazan Nil’in bir öykü kitabı oldu.",
          "Deniz, yağmurdan kaçmak için bir dükkâna girdi.",
        ],
      },
      {
        text: "Türkçe · Suna’nın bisikleti bozuldu. Ekin gruptan ayrılıp Suna’nın bisikletini eve kadar itti. “Dost kara günde belli olur.” sözü bu olaya neden uyar?",
        options: [
          "Ekin, zor anında Suna’yı yalnız bırakmadı.",
          "Ekin, bisiklet gezisine bir grupla çıktı.",
          "Suna, arkadaşlarıyla bisiklete bindi.",
        ],
      },
      {
        text: "Türkçe · “Ev alma, komşu al.” sözüne uygun bir öykü yazıyorsun. “Ailemle iki ev gezdik.” cümlesinden sonra hangisini yazarsın?",
        options: [
          "İlk evi seçtik çünkü odaları daha genişti.",
          "Bahçesinde iki elma ağacı olan evi seçtik.",
          "Komşuların birbirine yardım ettiği sokaktaki evi seçtik.",
        ],
      },
    ],
  },
}

export function isPlannedMotionWeek(assignment: TAssignment, grade: MotionGrade) {
  return assignment.grade === grade &&
    Date.parse(assignment.opens_at) === opensAt &&
    Date.parse(assignment.closes_at) === closesAt
}

export function matchMotionWeek(assignment: Assignment): WeekMatch | null {
  if (Date.parse(assignment.closes_at) !== closesAt) return null
  const grade = assignment.title === weeks[3].title ? 3 : assignment.title === weeks[4].title ? 4 : null
  if (!grade) return null

  const cues = weeks[grade].questions
  if (assignment.questions.length !== cues.length) return null
  const optionOrder: number[][] = []
  for (const [index, cue] of cues.entries()) {
    const question = assignment.questions[index]
    if (question.type !== 'mc' || question.text !== cue.text || question.options.length !== cue.options.length) return null
    const order = cue.options.map(option => question.options.indexOf(option))
    if (order.includes(-1)) return null
    optionOrder.push(order)
  }
  return { grade, optionOrder }
}

const workbookVersion = 'aralik18-v1'
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

export const isWorkbookRecord = (questions: Question[]) =>
  questions[0]?.defterSurum === workbookVersion && isText(questions[0].defterHtml)

export const isMotionWorkbook = (assignment: TAssignment, grade: MotionGrade) =>
  isPlannedMotionWeek(assignment, grade) && isWorkbookRecord(assignment.questions)

/** Defterle değiştirilebilecek, hâlâ eski on soruluk planlı kayıt. */
export const isImportableMotionWeek = (assignment: TAssignment) =>
  (assignment.grade === 3 || assignment.grade === 4) && isPlannedMotionWeek(assignment, assignment.grade) &&
  matchMotionWeek(assignment)?.grade === assignment.grade

function checkQuestion(value: unknown, seen: Set<string>): Question | null {
  if (!value || typeof value !== 'object') return null
  const q = value as Record<string, unknown>
  if (!isText(q.id) || seen.has(q.id) || !isText(q.text)) return null
  if (!Array.isArray(q.options) || !q.options.every(option => typeof option === 'string')) return null
  seen.add(q.id)
  if (q.type === 'open') return q.options.length === 0 && !('answer' in q) ? value as Question : null
  const answer = q.answer
  const ok = (q.type === 'mc' || q.type === 'tf') && q.options.length >= 2 &&
    typeof answer === 'number' && Number.isInteger(answer) && q.options[answer] !== undefined
  return ok ? value as Question : null
}

export type WorkbookPackage = { grade: MotionGrade; title: string; questions: Question[] }

export function parseWorkbookPackage(data: unknown): WorkbookPackage | string {
  const pack = data as { grade?: unknown; title?: unknown; questions?: unknown } | null
  if (!pack || typeof pack !== 'object' || (pack.grade !== 3 && pack.grade !== 4) || !isText(pack.title) || !Array.isArray(pack.questions) || pack.questions.length === 0)
    return 'Dosyada sınıf, başlık veya soru listesi eksik.'
  const seen = new Set<string>()
  const questions: Question[] = []
  for (const [index, raw] of pack.questions.entries()) {
    const question = checkQuestion(raw, seen)
    if (!question) return `${index + 1}. soru geçersiz.`
    questions.push(question)
  }
  if (questions.length !== (pack.grade === 3 ? 70 : 77) || choiceCount(questions) !== (pack.grade === 3 ? 24 : 29))
    return 'Bu sınıfın soru sayısı beklenenle uyuşmuyor.'
  if (!isWorkbookRecord(questions)) return 'İlk soruda defter sürümü veya defter içeriği yok.'
  return { grade: pack.grade, title: pack.title, questions }
}

const choiceOf = (value: unknown) =>
  typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
export const isOpenQuestion = (question: Question) => question.type === 'open'
export const choiceCount = (questions: Question[]) => questions.filter(question => !isOpenQuestion(question)).length
export const isChoiceCorrect = (question: Question, value: unknown) => !isOpenQuestion(question) && choiceOf(value) === question.answer
export const openAnswerText = (value: unknown) => typeof value === 'string' ? value.trim() : ''

/** Payda yalnız çoktan seçmeli sorular; açık cevaplar yanlış sayılmaz. */
export function scoreWorkbook(questions: Question[], answers: Record<string, string | number>) {
  const open = questions.filter(isOpenQuestion)
  return {
    correct: questions.filter(question => isChoiceCorrect(question, answers[question.id])).length,
    total: choiceCount(questions),
    openGiven: open.filter(question => openAnswerText(answers[question.id]) !== '').length,
    openTotal: open.length,
  }
}

export const motionPreviewLink = (grade: MotionGrade) => `#/ogretmen/deneme/${grade}`

export function createMotionPreviewDrafts(): DraftStore {
  const drafts = new Map<string, string>()
  return {
    getItem: key => drafts.get(key) ?? null,
    setItem: (key, value) => { drafts.set(key, value) },
    removeItem: key => { drafts.delete(key) },
  }
}

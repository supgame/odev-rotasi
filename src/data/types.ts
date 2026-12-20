import type { ActivityEvent, ActivityFilter, ActivityStudent } from './activity'
import type { QuickNote } from './messages'

export type Slot = 'skin' | 'fshape' | 'ears' | 'eyes' | 'cheek' | 'hair' | 'hcolor' | 'hat' | 'glasses' | 'clothes' | 'ccolor' | 'face' | 'mouth' | 'nose' | 'brow' | 'eshape' | 'pet' | 'pose' | 'bg' | 'held'
export type Equipped = Partial<Record<Slot, string>>
/** Yalnız başlangıç görünümü ve dükkân önerisi için; eşya kilitlemez. null = eski kayıt, görünüm değişmez. */
export type Gender = 'kiz' | 'erkek'

export interface Question {
  id: string
  type: 'mc' | 'tf' | 'open'
  defterHtml?: string
  defterSurum?: string
  text: string
  options: string[]
  answer?: number // yalnız öğretmen tarafında
  explanation?: string
}

export interface RosterStudent {
  id: string
  display_name: string
  animal: string
  grade: 3 | 4
  equipped: Equipped
  has_pin: boolean
  gender?: Gender | null
}

export interface ResultItem {
  id: string
  given: number | null
  answer: number
  ok: boolean
  explanation?: string
}

export interface SubmitResult {
  correct: number
  total: number
  stars_earned: number
  items: ResultItem[]
}

/** Tekrar oyunu (sunu1) sıralama satırı: yalnız oyun puanı (0-6, en iyi) ve arkadaş profili. */
export type ReviewRankRow = {
  rank: number
  score: number
  mine: boolean
  display_name: string
  animal: string
  equipped: Equipped
  gender?: Gender | null
  seed: string
}

export interface StudentHome {
  me: { id: string; display_name: string; animal: string; grade: 3 | 4; stars: number; equipped: Equipped; gender?: Gender | null }
  owned: string[]
  assignment: null | { id: string; title: string; closes_at: string; questions: Question[] }
  /** Yalnız açık ödev yokken: sıradaki ortak ödevin açılış saati. Öğrenilemediyse alan hiç gelmez. */
  next_opens_at?: string | null
  /** Yalnız sıradaki ödevin standart haftalık başlığındaki konu adları. */
  next_topics?: string[]
  my_result: SubmitResult | null
  past: { title: string; correct: number; total: number; stars_earned: number; created_at: string }[]
  classmates: { id: string; display_name: string; animal: string; equipped: Equipped; gender?: Gender | null }[]
  goal: { target: number; reward: string; current: number }
}

export interface ShopItem {
  id: string
  slot: Slot
  name: string
  price: number
}

// Öğretmen
export interface TStudent {
  id: string
  display_name: string
  animal: string
  grade: 3 | 4
  pin: string | null
  stars: number
  gender: Gender | null
}
export interface TAssignment {
  id: string
  grade: 3 | 4
  title: string
  opens_at: string
  closes_at: string
  questions: Question[]
}
export interface TSubmission {
  student_id: string
  correct: number
  total: number
  stars_earned: number
  source: 'online' | 'kagit'
  answers: Record<string, number | string>
  created_at: string
}
/** Soru kimliği → taslak cevap. Şık 0-tabanlı sayı, açık uç bitmiş metin ya da yalnız açık uçta yarım metin. */
export type DraftAnswers = Record<string, number | string | { partial: string }>
/** Öğretmenin gördüğü, henüz gönderilmemiş ödev taslağı. */
export interface TProgress {
  student_id: string
  answers: DraftAnswers
  updated_at: string
}
export interface TClass {
  name: string
  code: string
  goal_target: number
  goal_reward: string
}

interface TaskDetails {
  id: string
  title: string
  instruction: string
  kind: 'audio' | 'photo'
  closes_at: string
}
export interface Task extends TaskDetails { submitted_at: string | null }
/** Yetkili öğretmen isteğine ait, öğrenci oturumu içermeyen önizleme verisi. */
export type PreviewSnapshot = { home: StudentHome; tasks: Task[]; practice: TAssignment | null }
export interface TeacherTask extends TaskDetails {
  recipients: { student_id: string; submitted_at: string | null; expires_at: string | null }[]
}
/** Öğrencinin gördüğü kısa mesaj. pending/rejected yalnız kendi yazdığı mesajda gelir. */
export interface ClassmateMessage {
  id: string
  mine: boolean
  note: string | null // hazır not kodu
  text: string | null // kendi yazdığı metin veya kombinin okunabilir özeti
  outfit?: Equipped // yalnızca kombin kartında, gönderildiği andaki ürün kimlikleri
  status: 'sent' | 'pending' | 'rejected'
  unread: boolean
  at: string
}
type MessageWait = { wait_ms: number; wait_message_id: string | null }
export type MessageThread = { messages: ClassmateMessage[] } & MessageWait
export type SentMessage = ClassmateMessage & MessageWait
/** id: istemcinin ürettiği uuid. Yanıtı kaybolan gönderim aynı id ile yinelenir, ikinci mesaj oluşmaz. */
export type MessageInput = { id: string } & (
  | { note: QuickNote; text?: never; outfit?: never }
  | { text: string; note?: never; outfit?: never }
  | { outfit: Equipped; note?: never; text?: never }
)
/** Bir teslim: eski tek dosya veya içerik adımlarının sıralı ses klipleri. */
export type TaskMedia = string | string[]

export interface Api {
  /** Arkadaş id → okunmamış mesaj sayısı. */
  messageCounts(token: string): Promise<Record<string, number>>
  messages(token: string, peerId: string): Promise<MessageThread>
  sendMessage(token: string, peerId: string, input: MessageInput): Promise<SentMessage>
  readMessages(token: string, peerId: string, ids: string[]): Promise<void>
  activity(token: string, kind: string, detail?: string, peerId?: string): Promise<void>
  tActivity(filter: ActivityFilter): Promise<ActivityEvent[]>
  tActivityStudents(): Promise<ActivityStudent[]>
  studentTasks(token: string): Promise<Task[]>
  submitTask(token: string, taskId: string, media: TaskMedia): Promise<void>
  tTasks(): Promise<TeacherTask[]>
  tCreateTask(input: Omit<TaskDetails, 'id'> & { student_ids: string[] }): Promise<void>
  tTaskMedia(taskId: string, studentId: string): Promise<TaskMedia>
  tDeleteTask(taskId: string): Promise<void>
  mode: 'demo' | 'canli'
  roster(classCode: string): Promise<{ className: string; students: RosterStudent[] }>
  login(classCode: string, studentId: string, pin: string): Promise<string>
  studentLogout(token: string): Promise<void>
  home(token: string): Promise<StudentHome>
  submit(token: string, assignmentId: string, answers: Record<string, number>): Promise<SubmitResult>
  /** Yalnız açık ve öğrencinin sınıfına ait defter. Sonuç total = tüm soru sayısı, correct ve items yalnız şıklılar. */
  readWorkbook(token: string, assignmentId: string): Promise<string>
  submitWorkbook(token: string, assignmentId: string, answers: Record<string, string | number>): Promise<SubmitResult>
  /** Soru başına birleştirir: yalnız verilen anahtarlar değişir, null o sorunun taslağını siler. Öğrenci taslağı geri okuyamaz. */
  saveProgress(token: string, assignmentId: string, changes: Record<string, DraftAnswers[string] | null>): Promise<void>
  /** Teslim edilmiş açık sunu1 ödevinde 6 tur seçimini (orijinal 0/1/2) gönderir; puanı sunucu hesaplar, en iyisini tutar. */
  reviewRound(token: string, assignmentId: string, picks: number[]): Promise<ReviewRankRow[]>
  buy(token: string, itemId: string, expectedPrice: number): Promise<void>
  equip(token: string, slot: Slot, itemId: string | null): Promise<void>
  equipTogether(token: string, slot: Slot, itemId: string, clear: Slot[], expected: Equipped): Promise<void>
  setGender(token: string, gender: Gender): Promise<void>
  shop(): Promise<ShopItem[]>

  teacherLogin(email: string, password: string): Promise<void>
  teacherLogout(): Promise<void>
  teacherIsIn(): Promise<boolean>
  onTeacherSessionChange(notify: (teacherId: string | null) => void): () => void
  tClass(): Promise<TClass>
  tSaveClass(c: Partial<TClass>): Promise<void>
  tStudents(): Promise<TStudent[]>
  tPreview(studentId: string): Promise<PreviewSnapshot>
  tAddStudent(s: { display_name: string; grade: 3 | 4; gender: Gender | null }): Promise<void>
  tSetGender(id: string, gender: Gender | null): Promise<void>
  tDeleteStudent(id: string): Promise<void>
  tResetPin(id: string): Promise<void>
  tAssignments(): Promise<TAssignment[]>
  tSaveAssignment(a: Omit<TAssignment, 'id'> & { id?: string }): Promise<void>
  tDeleteAssignment(id: string): Promise<void>
  tSubmissions(assignmentId: string): Promise<TSubmission[]>
  tAddPaper(assignmentId: string, studentId: string, correct: number): Promise<void>
  /** Yalnız öğretmenin kendi sınıfındaki ödev; gönderen öğrencinin taslağı yoktur. */
  tProgress(assignmentId: string): Promise<TProgress[]>
}

export const ERR: Record<string, string> = {
  MEDYA_GECERSIZ: 'Bu dosya olmadı. Yeni bir fotoğraf çek ya da sesini yeniden kaydet.',
  MEDYA_YOK: 'Kayıt bulunamadı veya 7 günlük süresi doldu.',
  GOREV_GECERSIZ: 'Öğrenci seçimini, başlığı, yönergeyi ve son teslim tarihini kontrol et.',
  YETKISIZ: 'Bu işlem için öğretmen girişi yapmalısın.',
  PIN_HATALI: 'Şifre yanlış, bir daha dene.',
  KILITLI: 'Çok deneme yapıldı. 10 dakika sonra tekrar dene ya da öğretmenine sor.',
  OTURUM_YOK: 'Tekrar giriş yapman gerekiyor.',
  FIYAT_DEGISTI: 'Fiyat değişti. Dükkânı yeniden açıp fiyatı kontrol et.',
  YETERSIZ_YILDIZ: 'Yıldızın yetmiyor. Biraz daha ödev çöz!',
  ZATEN_GONDERILDI: 'Bu ödevi zaten gönderdin.',
  SET_KAPALI: 'Bu ödevin süresi bitti.',
  CEVAP_GECERSIZ: 'Boş kalan ya da okunamayan cevap var. Hepsini doldurup yeniden gönder.',
  DEFTER_YOK: 'Bu defter açılamadı. Öğretmenine haber ver.',
  TESLIM_YOK: 'Önce ödevi gönder, sonra oyunu oyna.',
  OYUN_YOK: 'Bu ödevde tekrar oyunu yok.',
  ARKADAS_HAZIR_DEGIL: 'Arkadaşın ilk girişini yaptığında ona mesaj gönderebilirsin.',
  ARKADAS_YOK: 'Bu arkadaşın artık sınıf listesinde görünmüyor.',
  KOMBIN_GECERSIZ: 'Bu kombindeki bir parça artık kullanılamıyor. Dükkânı yeniden açıp dene.',
  MESAJ_GECERSIZ: 'Bir mesaj yazıp yeniden dene. Görünmeyen özel karakterleri kaldır.',
  MESAJ_BUYUK: 'Bu mesaj gönderilemeyecek kadar büyük. Birkaç parça hâlinde gönder.',
  MESAJ_YOK: 'Mesaj bulunamadı veya süresi doldu.',
  CINSIYET_GECERSIZ: 'Kız ya da erkek kartından birini seç.',
}

export function errText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  for (const k of Object.keys(ERR)) if (m.includes(k)) return ERR[k]
  return 'Bir sorun çıktı: ' + m
}

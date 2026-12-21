export interface ActivityEvent {
  cursor?: string
  id: string
  at: string
  kind: string
  student_id: string
  student_name: string
  peer_id: string | null
  peer_name: string | null
  detail: string | null
  source: 'server' | 'app'
}

export interface ActivityFilter {
  studentId?: string
  peerId?: string
  category?: string
  from?: string
  until?: string
  before?: string
}

export type ActivityStudent = { id: string; display_name: string; grade: number }

export const ACTIVITY_PAGE_SIZE = 50
export const ACTIVITY_RETENTION_MS = 30 * 86400e3

export const ACTIVITY_GROUPS = {
  login: {
    login_ok: 'Giriş yaptı', login_first: 'İlk girişini yaptı', login_failed: 'Başarısız şifre denemesi',
    login_locked: 'Kilitliyken giriş denemesi', logout: 'Çıkış yaptı', pin_reset: 'Şifresi sıfırlandı',
  },
  // Sunucu profil hareketini bu eski kategori adıyla döndürür.
  messages: { profile: 'Arkadaşının profiline baktı' },
  homework: {
    homework_open: 'Ödevi açtı', question: 'Soruyu açtı', answer: 'Yanıt seçti', submission: 'Ödevi gönderdi',
    result: 'Sonuca baktı', answers_view: 'Yanıtları inceledi', task_open: 'Bireysel ödevi açtı',
    task_submit: 'Bireysel ödevi gönderdi', task_file: 'Dosya seçti', task_record: 'Ses kaydı aldı',
    task_play: 'Ses kaydını dinledi', task_photo: 'Fotoğrafı açtı',
  },
  shop: {
    shop_open: 'Dükkânı açtı', shop_filter: 'Dükkân filtresini değiştirdi', buy_open: 'Satın alma ekranını açtı', shop_tab: 'Dükkânda bölüme baktı', try_on: 'Eşya denedi', try_off: 'Denemeyi bıraktı',
    mirror: 'Aynayı açtı', buy: 'Eşya aldı', equip: 'Eşyayı taktı', unequip: 'Eşyayı çıkardı',
  },
  other: {
    home: 'Ana sayfayı açtı', avatar: 'Avatarla etkileşti', pet: 'Hayvanla oynadı',
    gender: 'Avatar seçimini değiştirdi', stars: 'Yıldız bakiyesi değişti', reward: 'Başardıklarım listesini değiştirdi',
    teacher_update: 'Hesap bilgisi güncellendi',
  },
} as const

export type ActivityCategory = keyof typeof ACTIVITY_GROUPS

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  login: 'Giriş ve şifre', messages: 'Arkadaşlar', homework: 'Ödevler', shop: 'Dükkân', other: 'Diğer',
}

/** Kaldırılan sohbetten kalan eski kayıtlar. Hiçbir ekranda gösterilmez. */
const REMOVED_KINDS = new Set(['conversation', 'message_sent', 'message_read'])
export const isRemovedActivity = (event: Pick<ActivityEvent, 'kind'>) => REMOVED_KINDS.has(event.kind)

const categories = Object.entries(ACTIVITY_GROUPS) as [ActivityCategory, Record<string, string>][]
export function describeActivity(kind: string) {
  const match = categories.find(([, labels]) => Object.hasOwn(labels, kind))
  return match ? { category: match[0], label: match[1][kind] } : { category: 'other' as const, label: 'Hesap hareketi' }
}

export const APP_ACTIVITY_KINDS = new Set([
  'home', 'avatar', 'pet', 'profile', 'homework_open', 'question', 'answer', 'result',
  'answers_view', 'task_open', 'task_file', 'task_record', 'task_play', 'task_photo', 'shop_open',
  'shop_tab', 'shop_filter', 'buy_open', 'try_on', 'try_off', 'mirror', 'reward',
])

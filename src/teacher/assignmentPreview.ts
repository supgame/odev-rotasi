import { publicAssignment } from '../data/studentRules'
import type { PreviewSnapshot, TAssignment } from '../data/types'

export function assignmentStatus(a: TAssignment, now: number) {
  if (now < Date.parse(a.opens_at)) return 'Bekliyor'
  return Date.parse(a.opens_at) <= now && now < Date.parse(a.closes_at) ? 'Açık' : 'Kapandı'
}

export function nextAssignmentChange(list: TAssignment[], now: number) {
  let next = Infinity
  for (const a of list) {
    for (const time of [Date.parse(a.opens_at), Date.parse(a.closes_at)]) {
      if (time > now && time < next) next = time
    }
  }
  return next
}

// Gerçek bir öğrenci seçilmez. Değerlendirme anahtarı yalnızca yerel deneme istemcisinde kalır.
export function assignmentSnapshot(a: TAssignment): PreviewSnapshot {
  return {
    practice: a,
    tasks: [],
    home: {
      me: { id: 'assignment-preview', display_name: 'Deneme', grade: a.grade, animal: 'cat', equipped: {}, stars: 0 },
      assignment: publicAssignment(a), my_result: null, owned: [], past: [], classmates: [],
      goal: { target: 100, reward: '', current: 0 },
    },
  }
}

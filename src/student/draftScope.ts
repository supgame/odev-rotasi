export type QuestionIdentity = { id: string }
export type DraftScope = 'r2' | 'legacy'

export function questionDraftScope(questions: readonly QuestionIdentity[]): DraftScope {
  return questions.length === 40 && questions.every((q, i) => q.id === `r2-q${i + 1}`) ? 'r2' : 'legacy'
}

export function localDraftKey(studentId: string, assignmentId: string, scope: DraftScope): string {
  return `odev-rotasi:taslak:${studentId}:${assignmentId}${scope === 'r2' ? ':r2' : ''}`
}

export function syncScopeSuffix(scope: DraftScope): string {
  return scope === 'r2' ? ':r2' : ''
}

// Sunucu, yalnız henüz teslim veya eşitlenmiş taslak yoksa iki sürümün açık
// soru alanlarını gönderir. İlk işareti çevrimdışıyken koyan çocuk kendi
// cihazındaki seçeneklerle sürdürür. Bu okuma cevap yazmaz veya taşımaz.
export function resumeOfflineDraft<T extends { id: string; options: string[] }>(
  studentId: string, assignmentId: string, current: T[], previous: T[],
  storage: Pick<Storage, 'getItem'>,
): T[] {
  if (questionDraftScope(current) !== 'r2' || previous.length !== current.length ||
      !previous.every((q, i) => q.id === `q${i + 1}`)) return current
  try {
    if (storage.getItem(localDraftKey(studentId, assignmentId, 'r2'))) return current
    const raw = storage.getItem(localDraftKey(studentId, assignmentId, 'legacy'))
    const answers = raw && JSON.parse(raw)?.answers
    if (answers && previous.some(q => Number.isInteger(answers[q.id]) &&
      answers[q.id] >= 0 && answers[q.id] < q.options.length)) return previous
  } catch { /* Depolama engelliyse yayımdaki sürümü kullan. */ }
  return current
}

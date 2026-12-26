import type { Question, StudentHome, SubmitResult } from '../data/types'

// 26 Aralık. Sınıftaki soruları ve öğretmen anahtarlarını siteye gömmeden paketi tanı.
// Sunucu aynı açık alanları kendi kayıtlarından ayrıca doğrular.
const signatures = {
  3: '79f333e6fae19927799364ac7567a73a052293718f5d221945ecb31ebdfef301',
  4: '45099d6eaeabfba0f1fa93cc1d7433d208479aa4abcf1ce91ddedbecb735e2bb',
}

export async function isStarSet(grade: 3 | 4, questions: Question[]): Promise<boolean> {
  if (questions.length !== 40 || !globalThis.crypto?.subtle) return false
  const fields = questions.map(({ id, type, text, options }) => [id, type, text, options])
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(fields))
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
    return hex === signatures[grade]
  } catch {
    // Ödev teslimi, oyun desteği bulunmayan bir cihazda da tamamlanabilsin.
    return false
  }
}

// Kâğıt notunun maddeleri yok. Taslak, yalnızca biten bir ders ve eksik sonuç yetmez.
export function completeStarResult(questions: Question[], result: SubmitResult | null): boolean {
  return questions.length === 40 && result?.total === 40 && result.items.length === 40 &&
    questions.every((q, i) => {
      const item = result.items[i]
      return item?.id === q.id && item.given !== null && Number.isInteger(item.given) &&
        item.given >= 0 && item.given < q.options.length
    })
}

/** İletişim gönderimden sonra kesilmişse yalnız aynı öğrenci ve aynı ödevin teyitli sonucunu kabul et. */
export async function submitForStarGame(
  home: StudentHome, send: () => Promise<SubmitResult>, read: () => Promise<StudentHome>,
): Promise<StudentHome> {
  const assignment = home.assignment!
  try {
    const result = await send()
    return { ...home, my_result: result, me: { ...home.me, stars: home.me.stars + result.stars_earned } }
  } catch (error) {
    const saved = await read().catch(() => null)
    if (saved?.me.id !== home.me.id || saved.me.grade !== home.me.grade ||
        saved.assignment?.id !== assignment.id || !completeStarResult(saved.assignment.questions, saved.my_result) ||
        !await isStarSet(saved.me.grade, saved.assignment.questions)) throw error
    return saved
  }
}

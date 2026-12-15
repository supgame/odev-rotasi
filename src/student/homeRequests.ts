import type { StudentHome } from '../data/types'

// Oturum değişince önceki okumanın sonucu da oturum hatası da geçersiz olur.
// Aynı oturumda en son başlatılan okuma veya doğrulanmış dükkân kaydı kazanır.
export function homeRequests(initial: string | null) {
  let active = initial
  let revision = 0
  return {
    current: (token: string | null) => active === token,
    reset(token: string | null) { active = token; revision++ },
    async read(token: string, load: (key: string) => Promise<StudentHome>,
      accept: (home: StudentHome) => void, fail: (error: unknown) => void) {
      if (active !== token) return
      const request = ++revision
      try {
        const home = await load(token)
        if (request === revision) accept(home)
      } catch (error) {
        if (request === revision) fail(error)
      }
    },
  }
}

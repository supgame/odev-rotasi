import type { StudentHome } from '../data/types'

type A = NonNullable<StudentHome['assignment']>
type Topic = { title: string; start: number }

const RANGE = /\d{1,2}\.\d{1,2}\.\d{2,4}\s*[–—-]\s*\d{1,2}\.\d{1,2}\.\d{2,4}/

// Haftalık paketteki konular. Yalnız başlık ile sorulardaki "Ders · metin" grupları eşleşirse bölünür.
export function topicsFor(a: A): Topic[] {
  const m = RANGE.exec(a.title)
  const head = m ? a.title.slice(0, m.index) : ''
  const rest = (m ? a.title.slice(m.index + m[0].length) : a.title).trim()
  const whole = [{ title: rest || a.title.trim(), start: 0 }]
  if (!m) return whole
  const names = rest.split(/\s+\/\s+/).filter(Boolean)

  const groups: { subject: string; start: number }[] = []
  for (const [k, q] of a.questions.entries()) {
    const sep = q.text.indexOf(' · ')
    if (sep < 1) return whole
    const subject = q.text.slice(0, sep).trim()
    if (groups[groups.length - 1]?.subject !== subject) groups.push({ subject, start: k })
  }
  if (names.length < 2 || groups.length !== names.length) return whole
  // Dersler ardışık olmalı ve başlıktaki sırayla geçmeli; yoksa konu adları yanlış gruba yazılabilir.
  const at = groups.map((g) => head.indexOf(g.subject))
  if (at.some((p, k) => p < 0 || (k > 0 && p <= at[k - 1]))) return whole
  return names.map((title, k) => ({ title, start: groups[k].start }))
}

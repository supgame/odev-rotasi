// Mevcut katalog kimlikleri. Öğretmen atama listesine ve eski pozlara dokunmaz.
export const WILD: Record<string, { label: string; reply: string; bg: string; effect: string }> = {
  wolf: { label: 'Kurtla birlikte ulu', reply: 'Auuuu!', bg: 'bg_night', effect: 'howl' },
  tiger: { label: 'Kaplanı oyuna çağır', reply: 'Hadi yarışalım!', bg: 'bg_autumn', effect: 'pounce' },
  dragon: { label: 'Ejderhaya kıvılcım saçtır', reply: 'Puf! Kıvılcımlar!', bg: 'bg_lava', effect: 'spark' },
  eagle: { label: 'Kartalı havalandır', reply: 'Zirveye uçalım!', bg: 'bg_mountain', effect: 'soar' },
}

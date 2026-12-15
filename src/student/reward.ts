// Kurulumla gelen eski ödül; öğretmen yazmadığı için ödül sayılmaz.
const LEGACY_REWARD = 'Pazartesi 15 dakika oyun!'

/** Öğretmenin kendi yazdığı ödül; yoksa boş metin. */
export function customReward(reward: string | null | undefined) {
  const text = (reward ?? '').trim()
  return text === LEGACY_REWARD ? '' : text
}

// Eski bir sekmedeki oyun düğmesi yarışma hakkı vermez. Sonuç ekranındaki
// puanı ancak aynı açık yarışma teyit edildikten sonra temizleyebiliriz.
export async function confirmCupEntry(target, check) {
  if (!check) return true
  const label = target.textContent
  target.setAttribute('aria-disabled', 'true')
  target.textContent = 'Yarışma kontrol ediliyor…'
  try {
    const allowed = await check()
    if (!target.isConnected) return false
    if (!allowed) {
      target.textContent = 'Bu yarışma artık açık değil.'
      return false
    }
    return true
  } catch {
    if (target.isConnected) {
      target.removeAttribute('aria-disabled')
      target.textContent = 'Bağlantını kontrol edip tekrar dene'
      target.title = label
    }
    return false
  }
}

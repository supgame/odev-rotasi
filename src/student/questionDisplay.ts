// Eski panel hazırlığı ilk soru ile aynı satırda saklar. Sadece gösterimi
// ayırıyoruz: kaydı değiştirmek öğrencinin kayıtlı cevabını silebilir.
const preparation = 'Kalemini ve defterini hazırla. Bu çalışmaya not verilmeyecek. Kopya çekmeden kendi başına dene.'
const separator = ' · '

export function questionDisplay(text: string, index: number) {
  const plain = { text, preparation: null }
  if (index !== 0) return plain

  const split = text.indexOf(separator)
  if (split < 1) return plain
  const start = split + separator.length
  if (!text.startsWith(preparation + ' ', start)) return plain
  const question = text.slice(start + preparation.length).trimStart()
  if (!question) return plain
  return { text: text.slice(0, start) + question, preparation }
}

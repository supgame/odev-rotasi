// Uçurtma Şenliği: yalnız oyunun kendi soruları ve cevap anahtarı. Öğrenci soru bankasından bağımsız.
// Her turun iki soru adayı var (yeniden oynayınca farklı çıkabilir); iki aday da aynı DOĞRU İNDEKS'i taşır.

import weekGame from './weekGame.json'

export type Grade = 3 | 4
export type KiteQ = { id: string; text: string; options: [string, string, string]; answer: 0 | 1 | 2; why: string }

/** Altı turun doğru orijinal seçenek indeksi; iki sınıf için de aynı. */
export const ANSWER_KEY: readonly (0 | 1 | 2)[] = [1, 2, 0, 2, 1, 0]
export const ROUNDS = 6

const q = (id: string, text: string, options: [string, string, string], answer: 0 | 1 | 2, why: string): KiteQ => ({ id, text, options, answer, why })

const G3: KiteQ[] = [
  q('ucurtma-3-01', 'Hangisi doğru yazılmış?', ['ayşe okula geldi.', 'Ayşe okula geldi.', 'Ayşe Okula geldi.'], 1, 'Cümle büyük harfle başlar, Ayşe de kişi adı. “okula” cümle ortasında küçük kalır.'),
  q('ucurtma-3-02', 'Hangisi doğru yazılmış?', ['bugün Emre oyun oynadı.', 'Bugün Emre oyun oynadı.', 'Bugün Emre Oyun oynadı.'], 1, 'Cümle “Bugün” diye büyük başlar, Emre adı da büyük olur. “oyun” küçük kalır.'),
  q('ucurtma-3-03', 'Cümlenin sonuna nokta koyacağız. Hangi cümleyi seçelim?', ['Kuş nerede', 'Kuş uçtu mu', 'Kuş dala kondu'], 2, 'Kuşun ne yaptığını söylüyoruz. Diğer iki cümlede cevap bekliyoruz.'),
  q('ucurtma-3-04', 'Hangi cümle bir olayı haber veriyor?', ['Topu kim attı?', 'Topa vurdun mu?', 'Top çime düştü.'], 2, 'Topun çime düştüğünü anlatan cümle noktayla biter.'),
  q('ucurtma-3-05', 'Hangisinin sonuna soru işareti gelir?', ['Kedi ne yedi', 'Kedi süt içti', 'Kedi uyudu'], 0, 'Ne yediğini soruyoruz. Soru cümlesini soru işaretiyle bitiririz.'),
  q('ucurtma-3-06', 'Hangi cümlede bir cevap bekliyoruz?', ['Sen de geldin mi', 'Duru eve geldi', 'Ben eve geldim'], 0, 'Birinin gelip gelmediğini öğrenmek istiyoruz. Sonuna soru işareti koyarız.'),
  q('ucurtma-3-07', '“Kim koştu?” sorusuna verilen yanıtı bul.', ['Efe koştu mu?', 'Kim koştu?', 'Efe koştu.'], 2, 'Efe koştu diyerek kimin koştuğunu bildirdik. Yanıtın sonuna nokta koyduk.'),
  q('ucurtma-3-08', 'Hangi sorunun sonunda doğru işaret var?', ['Kim geldi.', 'Nerede kaldın.', 'Sıra kimde?'], 2, 'Üç cümle de soru soruyor. Yalnız sonu soru işaretiyle biten doğru yazılmış.'),
  q('ucurtma-3-09', '“nerede kaldı nil” sorusunu düzelt.', ['Nerede kaldı nil?', 'Nerede kaldı Nil?', 'Nerede kaldı Nil.'], 1, 'Nerede cümlenin başında, Nil kişi adı. Bir soru sorduğumuz için sonda soru işareti var.'),
  q('ucurtma-3-10', '“efe gelmiş mi” sorusunu düzelt.', ['efe gelmiş mi?', 'Efe gelmiş mi?', 'Efe gelmiş mi.'], 1, 'Efe kişi adı ve cümlenin başında. Gelip gelmediğini sorduğumuz için sona soru işareti gelir.'),
  q('ucurtma-3-11', 'Duru gördüğünü anlatıyor. Hangi cümle doğru?', ['Ada su içti.', 'ada su içti.', 'Ada su içti?'], 0, 'Ada kişi adı olduğu için büyük harfle başlar. Duru bir olayı anlatıyor. Cümlesi noktayla biter.'),
  q('ucurtma-3-12', 'Biri soru soruyor. Hangisi doğru yazılmış?', ['Bunu Cem mi aldı?', 'Bunu cem mi aldı?', 'Bunu Cem mi aldı.'], 0, 'Cem kişi adıdır. İlk harfi büyük olur. Sorunun sonuna soru işareti gelir.'),
]

const G4: KiteQ[] = [
  q('ucurtma-4-01', '3 × 4 × 5 çarpımında 3 ile 5’in yerini değiştirirsek sonuç ne olur?', ['Küçülür', 'Aynı kalır', 'Büyür'], 1, 'Çarpanların yeri değişse de çarpım aynı kalır.'),
  q('ucurtma-4-02', '6 × 2 × 8 ile 8 × 2 × 6 için hangisi doğru?', ['8 × 2 × 6 daha büyük', 'İkisi eşit', '6 × 2 × 8 daha büyük'], 1, 'Aynı üç sayı, yalnız yerleri değişmiş. Çarpım değişmez, ikisi eşit.'),
  q('ucurtma-4-03', '(3 × 4) × 5 işleminde önce ne yapılır?', ['3 × 5', '4 × 5', '3 × 4'], 2, 'Parantezin içi önce hesaplanır. Parantezin içinde 3 × 4 var.'),
  q('ucurtma-4-04', '2 × (5 × 3) işleminde önce ne yapılır?', ['2 × 5', '2 × 3', '5 × 3'], 2, 'Önce parantezin içi: 5 × 3.'),
  q('ucurtma-4-05', '2 × (4 × 5) = ?', ['40', '10', '20'], 0, 'Önce parantezin içi: 4 × 5 = 20. Sonra 2 × 20 = 40.'),
  q('ucurtma-4-06', '(3 × 2) × 5 = ?', ['30', '15', '10'], 0, 'Önce parantezin içi: 3 × 2 = 6. Sonra 6 × 5 = 30.'),
  q('ucurtma-4-07', '3 × (7 × 6) = ?', ['21', '42', '126'], 2, 'Önce parantezin içi: 7 × 6 = 42. Sonra 3 × 42 = 126.'),
  q('ucurtma-4-08', '5 × (6 × 4) = ?', ['24', '30', '120'], 2, 'Önce parantezin içi: 6 × 4 = 24. Sonra 5 × 24 = 120.'),
  q('ucurtma-4-09', '4 × 6 × 5 hangisine eşittir?', ['4 × 6 × 3', '5 × 6 × 4', '4 × 5 × 3'], 1, 'Çarpanlar aynı: 4, 6 ve 5. Yerleri değişmiş, çarpım aynı.'),
  q('ucurtma-4-10', '2 × 9 × 5 hangisine eşittir?', ['2 × 9 × 4', '9 × 5 × 2', '2 × 9 × 6'], 1, 'Üç çarpan da aynı: 2, 9 ve 5. Yer değiştirmesi sonucu değiştirmez.'),
  q('ucurtma-4-11', '3 × (2 × 10) = ?', ['60', '30', '20'], 0, 'Önce parantezin içi: 2 × 10 = 20. Sonra 3 × 20 = 60.'),
  q('ucurtma-4-12', '2 × (6 × 7) = ?', ['84', '42', '14'], 0, 'Önce parantezin içi: 6 × 7 = 42. Sonra 2 × 42 = 84.'),
]

/** Tur başına iki aday: [0,1], [2,3] … */
export function candidates(grade: Grade, round: number, week = false): [KiteQ, KiteQ] {
  const bank = week ? weekGame[grade] as KiteQ[] : grade === 3 ? G3 : G4
  return [bank[round * 2], bank[round * 2 + 1]]
}

export const WARMUP = { text: '1 + 1 = ?', options: ['1', '2', '3'] as const, answer: 1 as const }

export type Plan = { q: KiteQ; order: number[] }

const rand = (n: number) => Math.floor(Math.random() * n)
const isIdentity = (o: number[]) => o.every((v, i) => v === i)

function shuffled(): number[] {
  const o = [0, 1, 2]
  for (let i = 2; i > 0; i--) { const j = rand(i + 1); [o[i], o[j]] = [o[j], o[i]] }
  return o
}

/** Ekrandaki sıra, orijinal seçenek indekslerinin bir permütasyonu: order[yer] = orijinal indeks.
 *  Hiçbir zaman çıplak [0,1,2] olmaz; doğru cevabın yeri üst üste iki turda aynı kalmaz. */
export function freshOrder(correct: number, prevCorrectSlot: number | null): number[] {
  for (let t = 0; t < 50; t++) {
    const o = shuffled()
    if (isIdentity(o)) continue
    if (prevCorrectSlot !== null && o.indexOf(correct) === prevCorrectSlot) continue
    return o
  }
  return [2, 0, 1]
}

/** Yeni oyun: her tur için iki adaydan biri (öncekinden farklı olanı tercih eder) ve ekran sırası. */
export function buildSession(grade: Grade, lastIds: readonly string[] = [], week = false): Plan[] {
  let prevSlot: number | null = null
  const plans: Plan[] = []
  for (let r = 0; r < ROUNDS; r++) {
    const [a, b] = candidates(grade, r, week)
    const fresh = [a, b].filter((c) => !lastIds.includes(c.id))
    const pool = fresh.length ? fresh : [a, b]
    const pick = pool[rand(pool.length)]
    const order = freshOrder(pick.answer, prevSlot)
    prevSlot = order.indexOf(pick.answer)
    plans.push({ q: pick, order })
  }
  return plans
}

export function scoreOf(picks: readonly number[]): number {
  return picks.reduce<number>((s, p, i) => s + (p === ANSWER_KEY[i] ? 1 : 0), 0)
}

// ---- Örnek sıralama (token yokken): gerçek arkadaş değil ----
export type DemoMate = { name: string; animal: string; seed: string; equipped: { hair: string; skin: string; hcolor: string; ccolor: string } }
export const DEMO_MATES: readonly DemoMate[] = [
  { name: 'Örnek Tilki', animal: 'fox', seed: 'ornek-tilki', equipped: { hair: 'hair_ponytail', skin: 'skin_light', hcolor: 'hcolor_auburn', ccolor: 'ccolor_mint' } },
  { name: 'Örnek Tavşan', animal: 'rabbit', seed: 'ornek-tavsan', equipped: { hair: 'hair_curly', skin: 'skin_dark', hcolor: 'hcolor_black', ccolor: 'ccolor_red' } },
  { name: 'Örnek Civciv', animal: 'chick', seed: 'ornek-civciv', equipped: { hair: 'hair_bob', skin: 'skin_wheat', hcolor: 'hcolor_blonde', ccolor: 'ccolor_lemon' } },
  { name: 'Örnek Kedi', animal: 'cat', seed: 'ornek-kedi', equipped: { hair: 'hair_spiky', skin: 'skin_tan', hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_purple' } },
]

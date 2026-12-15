// Renk ve baskı birlikte taşınır. Parça önbelleği de aynı anahtarı kullanır.
// Desen yalnız kumaş maskesinin içinde, o pozun gerçek gölge ve kıvrımlarında görünür.
export type Print = 'rally' | 'cosmos' | 'daisy'
export const printedDye = (color: string, print: Print) => color + ':' + print

const cream = [255, 242, 192]
const ember = [250, 94, 41]
const ink = [23, 38, 74]
const ice = [95, 226, 230]
const white = [255, 252, 242]

export function printAt(print: string, x: number, y: number) {
  if (print === 'rally') {
    // Çapraz yarış şeridi ve damalı bayrak.
    const v = (y + x * .44) % 136
    if (v < 6 || v > 130) return ember
    if (v < 10 || v > 126) return ink
    if (v < 38) return (Math.floor((x - y * .44 + 256) / 14) + Math.floor((v - 10) / 14)) % 2 ? white : ink
    if (v < 43) return ember
    if (v < 49) return ink
  } else if (print === 'cosmos') {
    const row = Math.floor(y / 65)
    const u = (x + 48 * (row % 2)) % 96 - 48, v = y % 65 - 32
    const a = Math.abs(u), b = Math.abs(v + u * .34)
    if (a < 23 && b < 2.7) return cream
    if (u*u + v*v < 160) return u + v > 4 ? [117, 104, 221] : ice
    const s = Math.abs(u - 32), t = Math.abs(v + 18)
    if (s + t < 8 && s*t < 5) return white
    if ((u+29)**2 + (v-18)**2 < 7) return cream
  } else if (print === 'daisy') {
    const u = (x + 24 * (Math.floor(y / 46) % 2)) % 48 - 24, v = y % 46 - 23
    if (u*u + v*v < 19) return [255, 168, 42]
    const a = Math.abs(u), b = Math.abs(v)
    if (a*a + (b-8)**2 < 26 || (a-7)**2 + (b-4)**2 < 22) return white
    if ((a-17)**2 + (b-16)**2 < 5) return cream
  }
}

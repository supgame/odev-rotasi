import type { Chess } from 'chess.js'
import { endingAdvice, fallback, type Advice, type Request } from './engine.ts'
import { type Level, twiceSeen } from './match.ts'

// Her istek kendi işçisine ait. Geri al, çık ve yeni maç önceki hesabı sonlandırır.
export function askCoach(game: Chess, level: Level, onReply: (advice: Advice) => void) {
  const repeats = twiceSeen(game)
  // Üç taşın tablosu kulüple birlikte bir kez gelir. Her hamlede yeniden
  // kurulan arama işçisine tablo kopyası göndermeye gerek kalmaz.
  const ending = endingAdvice(game, repeats, Math.random)
  if (ending) {
    onReply(ending)
    return () => {}
  }
  let worker: Worker | undefined
  let active = true
  const cancel = () => {
    active = false
    worker?.terminate()
    window.clearTimeout(timer)
  }
  function reply(candidate?: Advice | null) {
    if (!active) return
    cancel()
    const advice = candidate && game.moves({ verbose: true }).some(m => m.lan === candidate.code) ? candidate : fallback(game)
    if (advice) onReply(advice)
  }
  const timer = window.setTimeout(() => reply(), 4000)
  try {
    worker = new Worker(new URL('./coach.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Advice | null>) => reply(data)
    worker.onmessageerror = () => reply()
    worker.onerror = () => reply()
    worker.postMessage({ fen: game.fen(), level, repeats } satisfies Request)
  } catch { reply() }
  return cancel
}

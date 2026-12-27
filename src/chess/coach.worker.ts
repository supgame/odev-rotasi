import { Chess } from 'chess.js'
import { suggest, type Request } from './search.ts'

self.onmessage = ({ data }: MessageEvent<Request>) => {
  try { self.postMessage(suggest(new Chess(data.fen), data.level, Math.random, undefined, data.repeats)) }
  catch { self.postMessage(null) }
}

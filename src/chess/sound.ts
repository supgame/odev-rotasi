// Kısa ve titreşimsiz ahşap taş tıkırtısı. Yalnız oyun açıldıktan ve kullanıcı
// dokunduktan sonra ses bağlamı kurulur. Ses yoksa hamle yine yapılır.
export function createPieceAudio() {
  let ctx: AudioContext | undefined
  function unlock() {
    try {
      ctx ??= new AudioContext()
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    } catch { /* Bu tarayıcıda sessiz. */ }
  }
  function play(kind: 'move' | 'capture' | 'finish') {
    if (!ctx || ctx.state !== 'running') return
    const duration = kind === 'capture' ? .11 : .075
    const length = Math.round(ctx.sampleRate * duration)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const samples = buffer.getChannelData(0)
    const pitch = kind === 'capture' ? 395 : 660
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate
      const phase = 2 * Math.PI * pitch * t
      const knock = Math.sin(phase) + .5 * Math.sin(1.59 * phase) + .27 * Math.sin(2.38 * phase)
      const noise = (Math.random() * 2 - 1) * Math.exp(-t * 210)
      samples[i] = .17 * (knock + noise) * Math.exp(-6 * t / duration) * Math.min(1, t * 1200)
    }
    for (const delay of kind === 'finish' ? [0, .105] : [0]) {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(ctx.destination)
      source.start(ctx.currentTime + delay)
    }
  }
  return { unlock, play, close() { void ctx?.close().catch(() => {}); ctx = undefined } }
}

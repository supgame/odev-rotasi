const glyphs = {
  close: 'M6 6l12 12M6 18 18 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  play: 'm8 5 11 7-11 7z',
  next: 'M4 12h16m-7-7 7 7-7 7',
  undo: 'm9 4-6 6 6 6M3 10h10a7 7 0 0 1 7 7v2',
  flip: 'm4 10 3-4 3 4M7 6v13m13-5-3 4-3-4m3 4V5',
  hint: 'M8.5 15C8 13 5 12 5 9a7 7 0 0 1 14 0c0 3-3 4-3.5 6zM9 18h6m-5 3h4',
  tick: 'm4 12 5 5L20 6',
  sound: 'M4 9h4l5-4v14l-5-4H4zM17 8c2 2 2 6 0 8M20 5c4 4 4 10 0 14',
  quiet: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6 2V5',
  arrow: 'm9 5 7 7-7 7',
  restart: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  two: 'M2 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M8 3a3.7 3.7 0 1 1 0 7.4A3.7 3.7 0 0 1 8 3Zm8 1a3.5 3.5 0 0 1 0 7m1 3c4 0 5 3 5 6',
  award: 'M6 13 4 22l5-2 3 2 3-2 5 2-2-9M12 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM9 9l2 2 4-4',
} as const

export function Mark({ name, size = 20 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="2.1"
    strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={glyphs[name]} /></svg>
}

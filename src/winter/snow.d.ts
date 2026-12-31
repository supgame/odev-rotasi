import type { WinterPack } from './model'
export function mountSnow(root: HTMLElement, pack: WinterPack, exit: () => void,
  report: (picks: number[] | null) => void, live: boolean): () => void

import type { WinterPack } from './model'
export function mountSnow(root: HTMLElement, pack: WinterPack, exit: () => void,
  report: (picks: number[] | null) => void, live: boolean, fromHome?: boolean, checkCup?: () => Promise<boolean>): () => void
export function showCupSave(root: HTMLElement, saved: boolean, error?: string): void
export function cupSaveError(code: string, retrying: boolean): string

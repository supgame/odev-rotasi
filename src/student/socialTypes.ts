export type Seen = 'recent' | 'today' | 'yesterday' | 'older'
export interface MangalaGame {
  id: string
  host: string
  guest: string
  status: 'pending' | 'playing' | 'finished'
  board: number[]
  turn: string
  version: number
  winner: string | null
  reason: null | 'resign' | 'complete'
  expires_at: string
}
export interface SocialState {
  seen: Partial<Record<string, Seen>>
  stars: number
  game: MangalaGame | null
}
export type SocialRequest =
  | { action: 'state' | 'touch' }
  | { action: 'invite'; target: string }
  | { action: 'accept' | 'decline' | 'cancel' | 'resign'; game: string }
  | { action: 'move'; game: string; pit: number; version: number }
export type SocialApi = (token: string, request: SocialRequest) => Promise<SocialState>

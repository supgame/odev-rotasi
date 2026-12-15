export type Frame = {
  say: string
  cue?: 'factor' | 'write' | 'split'
  practice?: {
    prompt: string
    choices: string[]
    correct: number
    hint: string
  }
  caption?: string
  clock?: [number,number]
  focus?: 'hour'|'minute'|'tens'|'ones'|'left'|'right'|'carry'|'result'
  digital?: string
  top?: number
  factor?: number
  carry?: number
  result?: string
  note?: string
  line?: string // *highlighted text*
  art?: string
  phase?: number
}
export type StageProps = {grade:3|4; index:number; options:string[]; answer?:number; onPick:(k:number|undefined)=>void; intro:boolean}

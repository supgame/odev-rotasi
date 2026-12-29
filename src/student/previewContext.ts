import { createContext, useContext } from 'react'
import { api } from '../data/api'
import type { IcePrizes } from '../data/types'
import type { RaceClient } from '../race/model'
import type { StudentApi } from '../data/preview'

export const PREVIEW_TOKEN = 'preview'
export type DraftStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type PreviewContext = {
  testRace?: RaceClient
  testLogin?: boolean
  testPrizes?: IcePrizes | null
  client: StudentApi
  drafts: DraftStore
  opened: Set<string>
  taskDrafts: Map<string, string>
}

export const StudentPreviewContext = createContext<PreviewContext | null>(null)

export function createPreviewContext(client: StudentApi): PreviewContext {
  const drafts = new Map<string, string>()
  return {
    client,
    drafts: {
      getItem: key => drafts.get(key) ?? null,
      setItem: (key, value) => { drafts.set(key, value) },
      removeItem: key => { drafts.delete(key) },
    },
    opened: new Set(),
    taskDrafts: new Map(),
  }
}

export function useStudentPreview(token: string | null) {
  const preview = useContext(StudentPreviewContext)
  if ((token === PREVIEW_TOKEN) !== (preview !== null)) throw new Error('Deneme oturumu geçersiz.')
  return preview
}

export function useStudentApi(token: string | null): StudentApi {
  return useStudentPreview(token)?.client ?? api
}

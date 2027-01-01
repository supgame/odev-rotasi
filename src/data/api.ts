import { mockApi } from './mock'
import { makeSupabaseApi } from './supabaseApi'
import type { Api } from './types'
import { url, key } from './config'

export const CLASS_CODE = (import.meta.env.VITE_CLASS_CODE as string | undefined) ?? 'DOGANLI'

export const api: Api = url && key ? makeSupabaseApi(url, key, CLASS_CODE) : mockApi

import type { Task, TaskMedia } from './types'
import { buildTaskSteps, MAX_TASK_RECORDINGS } from '../student/taskSequence.ts'

type TaskContent = Pick<Task, 'kind' | 'instruction'>

export function recordingCount(task: TaskContent) {
  return buildTaskSteps({ kind: task.kind, instruction: task.instruction.trim() }).filter(step => step.record).length
}

/** Yeni teslimi kontrol et. Eski tek dosyalı teslimleri okurken bu sayıyı dayatma. */
export function validateTaskSubmission(task: TaskContent, media: TaskMedia) {
  validateTaskMedia(task.kind, media)
  if (task.kind === 'audio' && recordingCount(task) !== (Array.isArray(media) ? media.length : 1)) {
    throw new Error('MEDYA_GECERSIZ')
  }
}

/** Her dosya eski tek dosya kuralını korur; dizi yalnız 2–16 ses klibi olabilir. */
export function validateTaskMedia(kind: Task['kind'], media: unknown): asserts media is TaskMedia {
  const invalid = new Error('MEDYA_GECERSIZ')
  if (Array.isArray(media)) {
    if (kind !== 'audio' || media.length < 2 || media.length > MAX_TASK_RECORDINGS) throw invalid
    for (const clip of media) validateSingle('audio', clip)
  } else validateSingle(kind, media)
}

function validateSingle(kind: Task['kind'], media: unknown) {
  const invalid = new Error('MEDYA_GECERSIZ')
  if (typeof media !== 'string' || media.length > 1398359) throw invalid
  const pattern = kind === 'photo' ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/
    : /^data:audio\/(?:webm|ogg|mp4|wav|mpeg|aac)(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,([A-Za-z0-9+/]+={0,2})$/
  const encoded = pattern.exec(media)?.[1]
  if (!encoded || encoded.length % 4) throw invalid
  let bytes: string
  try { bytes = atob(encoded) } catch { throw invalid }
  if (!bytes.length || bytes.length > 1048576 ||
      (kind === 'photo' && (!bytes.startsWith('\xff\xd8') || !bytes.endsWith('\xff\xd9')))) throw invalid
}

/** RPC türü bilinmiyorsa tek dosya MIME başlığından anlaşılır. Çoklu teslim yalnız seslidir. */
export function validateTaskPayload(media: unknown): asserts media is TaskMedia {
  validateTaskMedia(typeof media === 'string' && media.startsWith('data:image/') ? 'photo' : 'audio', media)
}

/** Eski tek dosya sonucu da yeni RPC'den tek elemanlı dizi olarak döner. */
export function taskMediaFromClips(clips: unknown): TaskMedia {
  if (!Array.isArray(clips) || clips.some(clip => typeof clip !== 'string')) throw new Error('MEDYA_GECERSIZ')
  const media = clips.length === 1 ? clips[0] : clips
  validateTaskPayload(media)
  return media
}

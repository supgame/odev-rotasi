// Canlı mod: SOZLESME.md'deki RPC'ler ve öğretmen için RLS'li tablolar.
import { createClient } from '@supabase/supabase-js'
import { uuid } from './requestId.ts'
import { recordingCount, taskMediaFromClips, validateTaskPayload } from './taskMedia.ts'
import type { ActivityStudent } from './activity'
import type { Api, Gender, PreviewSnapshot, Question, ReviewRankRow, RosterStudent, SentMessage, ShopItem, StudentHome, SubmitResult, TAssignment, TClass, TProgress, TStudent, TSubmission } from './types'

export function makeSupabaseApi(url: string, anonKey: string, classCode: string): Api {
  const sb = createClient(url, anonKey) // öğretmen (oturumlu)
  // Öğrenci istekleri hep anonim gider: aynı tarayıcıda öğretmen girişi varken de öğrenci RPC'leri (yalnız anon'a açık) çalışsın.
  const pub = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'odev-rotasi-ogrenci' } })

  async function rpc<T>(fn: string, args: Record<string, unknown>, client = sb): Promise<T> {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw new Error(error.message)
    return data as T
  }
  const srpc = <T,>(fn: string, args: Record<string, unknown>) => rpc<T>(fn, args, pub)
  // Mesaj isteği askıda kalırsa ekran beklemesin; gönderim aynı kimlikle güvenle yinelenir.
  async function message<T>(fn: string, args: Record<string, unknown>, client = pub): Promise<T> {
    const { data, error } = await client.rpc(fn, args).abortSignal(AbortSignal.timeout(10_000))
    if (error) throw new Error(error.message)
    return data as T
  }
  // Yalnız aynı kimlikle tekrarı güvenli hareket ve çıkış istekleri.
  // PIN, teslim ve para harcayan işlemler burada asla tekrarlanmaz.
  async function deliver(fn: 'student_activity' | 'student_logout', args: Record<string, unknown>) {
    const delays = [600, 2500, 8000, 20000, 40000]
    for (let i = 0; ; i++) {
      const { error, status } = await pub.rpc(fn, args).abortSignal(AbortSignal.timeout(10_000))
      if (!error) return
      if (![0, 408, 502, 503, 504].includes(status) || i === delays.length) throw new Error(error.message)
      await new Promise<void>((done) => {
        function resume() {
          clearTimeout(timer)
          globalThis.removeEventListener?.('online', resume)
          done()
        }
        const timer = setTimeout(resume, delays[i])
        globalThis.addEventListener?.('online', resume, { once: true })
      })
    }
  }
  async function classId(): Promise<string> {
    const { data, error } = await sb.from('classes').select('id').eq('code', classCode).abortSignal(AbortSignal.timeout(10_000)).single()
    if (error) throw new Error(error.message)
    return data.id
  }
  function must<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new Error(r.error.message)
    return r.data as T
  }

  return {
    mode: 'canli',
    messageCounts: token => message('student_message_counts', { p_token: token }),
    messages: (token, peerId) => message('student_messages_with_wait', { p_token: token, p_peer_id: peerId }),
    async sendMessage(token, peerId, { id, note, text, outfit }) {
      const target = { p_token: token, p_peer_id: peerId, p_client_id: id }
      if (outfit !== undefined) {
        if (note !== undefined || text !== undefined) throw new Error('MESAJ_GECERSIZ')
        return message('student_send_outfit', { ...target, p_outfit: outfit })
      }
      // Eski metin RPC'si aynı kimlik ve birebir özetle çağrıldığında ilk kartı döndürebilir.
      // Bir kartı düz metnin başarı yanıtı olarak kabul etme.
      const sent = await message<SentMessage>('student_send_message', {
        ...target, p_note: note ?? null, p_text: text ?? null,
      })
      if (sent?.outfit) throw new Error('MESAJ_GECERSIZ')
      return sent
    },
    readMessages: (token, peerId, ids) => message('student_read_messages', { p_token: token, p_peer_id: peerId, p_ids: ids }),
    async activity(token, kind, detail, peerId) {
      await deliver('student_activity', { p_event_id: uuid(), p_token: token, p_kind: kind, p_detail: detail ?? null, p_peer_id: peerId ?? null })
    },
    tActivity: async filter => message('teacher_activity', {
      p_class_id: await classId(), p_student_id: filter.studentId ?? null, p_peer_id: filter.peerId ?? null,
      p_category: filter.category ?? null, p_from: filter.from ?? null, p_until: filter.until ?? null, p_before: filter.before ?? null,
    }, sb),
    async tActivityStudents() {
      return must(await sb.from('students').select('id,display_name,grade').eq('class_id', await classId())
        .order('grade').order('display_name').abortSignal(AbortSignal.timeout(10_000))) as ActivityStudent[]
    },
    studentTasks: token => srpc('student_tasks', { p_token: token }),
    async submitTask(token, id, media) {
      validateTaskPayload(media)
      const args = { p_token: token, p_task_id: id }
      if (Array.isArray(media)) await srpc('submit_task_clips', { ...args, p_clips: media })
      else await srpc('submit_task', { ...args, p_media: media })
    },
    tTasks: async () => rpc('teacher_tasks', { p_class_id: await classId() }),
    async tCreateTask(task) {
      const args = {
        p_class_id: await classId(), p_student_ids: task.student_ids, p_title: task.title,
        p_instruction: task.instruction, p_closes_at: task.closes_at,
      }
      if (task.kind === 'audio') await rpc('teacher_create_audio_task', { ...args, p_expected_clips: recordingCount(task) })
      else await rpc('teacher_create_task', { ...args, p_kind: task.kind })
    },
    async tTaskMedia(id, studentId) {
      const clips = await rpc('teacher_task_clips', { p_task_id: id, p_student_id: studentId })
      return taskMediaFromClips(clips)
    },
    tDeleteTask: id => rpc('teacher_delete_task', { p_task_id: id }),
    async roster(code) {
      const r = await srpc<{ class: { name: string }; students: RosterStudent[] }>('roster', { p_class_code: code })
      return { className: r.class.name, students: r.students }
    },
    async login(code, studentId, pin) {
      const r = await srpc<{ token?: string; code?: string }>('student_login', { p_class_code: code, p_student_id: studentId, p_pin: pin })
      if (!r.token) throw new Error(r.code ?? 'OTURUM_YOK')
      return r.token
    },
    studentLogout: token => deliver('student_logout', { p_token: token }),
    async home(token) {
      const args = { p_token: token }
      const response = await pub.rpc('student_home_with_schedule', args)
      if (!response.error) return response.data as StudentHome
      if (response.error.code !== 'PGRST202') throw new Error(response.error.message)

      // 0033 kurulmadıysa eski öğrenci ekranını ve varsa 0030'dan açılışı al.
      const home = await srpc<StudentHome>('student_home', args)
      if (home.assignment) return home
      const { data, error } = await pub.rpc('next_assignment_open', args).abortSignal(AbortSignal.timeout(4000))
      if (error?.message === 'OTURUM_YOK') throw new Error(error.message)
      if (!error && (data === null || (typeof data === 'string' && Number.isFinite(Date.parse(data))))) {
        home.next_opens_at = data
      }
      return home
    },
    submit: (token, assignmentId, answers) => srpc<SubmitResult>('submit_assignment', { p_token: token, p_assignment_id: assignmentId, p_answers: answers }),
    readWorkbook: (token, assignmentId) => srpc<string>('read_workbook', { p_token: token, p_assignment_id: assignmentId }),
    submitWorkbook: (token, assignmentId, answers) => srpc<SubmitResult>('submit_workbook', { p_token: token, p_assignment_id: assignmentId, p_answers: answers }),
    // 0043: sunucu soru başına birleştirir; yanıt taslağı geri vermez. Yineleme kararı ekrana kalır.
    async saveProgress(token, assignmentId, changes) {
      await message('save_homework_progress', { p_token: token, p_assignment_id: assignmentId, p_changes: changes })
    },
    // 0044: puanı sunucu çözümden hesaplar; yanıt yalnız aynı sınıf ve seviyenin sırası. Otomatik yinelenmez.
    reviewRound: (token, assignmentId, picks) => message<ReviewRankRow[]>('save_review_round', { p_token: token, p_assignment_id: assignmentId, p_picks: picks }),
    async buy(token, itemId, expectedPrice) {
      await srpc('buy_item', { p_token: token, p_item_id: itemId, p_expected_price: expectedPrice })
    },
    async equip(token, slot, itemId) {
      await srpc('equip_item', { p_token: token, p_slot: slot, p_item_id: itemId })
    },
    async equipTogether(token, slot, itemId, clear, expected) {
      await srpc('equip_together', { p_token: token, p_slot: slot, p_item_id: itemId, p_clear: clear, p_expected: expected })
    },
    async setGender(token, gender) { await srpc('set_my_gender', { p_token: token, p_gender: gender }) },
    async shop() {
      const rows = must(await pub.from('shop_items').select('id,slot,name,price').order('price')) as ShopItem[]
      return rows
    },

    async teacherLogin(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(error.message)
    },
    async teacherLogout() {
      const { error } = await sb.auth.signOut()
      if (error) throw new Error(error.message)
    },
    async teacherIsIn() { return !!(await sb.auth.getSession()).data.session },
    onTeacherSessionChange(notify) {
      const { data: { subscription } } = sb.auth.onAuthStateChange((_event, session) => notify(session?.user.id ?? null))
      return () => subscription.unsubscribe()
    },
    async tClass() { return must(await sb.from('classes').select('name,code,goal_target,goal_reward').eq('code', classCode).abortSignal(AbortSignal.timeout(10_000)).single()) as TClass },
    async tSaveClass(c) { must(await sb.from('classes').update(c).eq('code', classCode)) },
    async tStudents() {
      const cid = await classId()
      const rows = must(await sb.from('students').select('id,display_name,animal,grade,pin,gender').eq('class_id', cid).order('grade').order('display_name')) as Omit<TStudent, 'stars'>[]
      const { data: bal } = await sb.rpc('teacher_star_balances', { p_class_id: cid })
      const map = new Map<string, number>((bal ?? []).map((b: { student_id: string; stars: number }) => [b.student_id, b.stars]))
      return rows.map((r) => ({ ...r, stars: map.get(r.id) ?? 0 }))
    },
    async tPreview(studentId) {
      const cid = await classId()
      const snapshot = await rpc<PreviewSnapshot>('teacher_student_preview', { p_class_id: cid, p_student_id: studentId })
      // RPC defter alanlarını atar. Yalnız defterde, aynı sınıfın aynı kaydının ilk sorusu eşleşirse öğretmen RLS'iyle tamamla.
      const practice = snapshot?.practice
      const first = practice?.questions?.[0]
      if (!practice || !first || !practice.questions.some(q => q.type === 'open')) return snapshot
      const row = must(await sb.from('assignments').select('first:questions->0').eq('id', practice.id).eq('class_id', cid)
        .abortSignal(AbortSignal.timeout(10_000)).maybeSingle()) as { first: Question | null } | null
      const saved = row?.first
      if (saved && saved.id === first.id && saved.defterSurum === 'aralik18-v1' && typeof saved.defterHtml === 'string') {
        practice.questions[0] = { ...first, defterHtml: saved.defterHtml, defterSurum: saved.defterSurum }
      }
      return snapshot
    },
    async tAddStudent(s) { must(await sb.from('students').insert({ ...s, animal: 'none', class_id: await classId() })) },
    async tSetGender(id, gender: Gender | null) { must(await sb.from('students').update({ gender }).eq('id', id)) },
    async tDeleteStudent(id) { must(await sb.from('students').delete().eq('id', id)) },
    async tResetPin(id) { await rpc('teacher_reset_pin', { p_student_id: id }) },
    async tAssignments() {
      return must(await sb.from('assignments').select('id,grade,title,opens_at,closes_at,questions').eq('class_id', await classId()).order('opens_at', { ascending: false })) as TAssignment[]
    },
    async tSaveAssignment(a) {
      const row = { ...a, class_id: await classId() }
      if (a.id) must(await sb.from('assignments').update(row).eq('id', a.id))
      else must(await sb.from('assignments').insert(row))
    },
    async tDeleteAssignment(id) { must(await sb.from('assignments').delete().eq('id', id)) },
    async tSubmissions(assignmentId) {
      return must(await sb.from('submissions').select('student_id,correct,total,stars_earned,source,answers,created_at').eq('assignment_id', assignmentId)) as TSubmission[]
    },
    async tAddPaper(assignmentId, studentId, correct) { await rpc('teacher_add_paper', { p_assignment_id: assignmentId, p_student_id: studentId, p_correct: correct }) },
    tProgress: assignmentId => message<TProgress[]>('teacher_homework_progress', { p_assignment_id: assignmentId }, sb),
  }
}

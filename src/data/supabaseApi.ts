// Canlı mod: SOZLESME.md'deki RPC'ler ve öğretmen için RLS'li tablolar.
import { createClient } from '@supabase/supabase-js'
import { resumeOfflineDraft } from '../student/draftScope.ts'
import { uuid } from './requestId.ts'
import { recordingCount, taskMediaFromClips, validateTaskPayload } from './taskMedia.ts'
import type { ActivityStudent } from './activity'
import type { Api, Gender, IcePrizes, PreviewSnapshot, Question, ReviewRankRow, RosterStudent, ShopItem, StudentHome, SubmitResult, TAssignment, TClass, TProgress, TStudent, TestProfile, TSubmission } from './types'

function withDeviceDraft(home: StudentHome) {
  const a = home.assignment as (StudentHome['assignment'] & { resume_questions?: Question[] }) | null
  if (home.my_result || !a?.resume_questions) return home
  const { resume_questions, ...assignment } = a
  try {
    assignment.questions = resumeOfflineDraft(home.me.id, a.id, a.questions, resume_questions, localStorage)
  } catch { /* Depolamaya izin verilmemiş olabilir. */ }
  return { ...home, assignment }
}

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
  // İstek askıda kalırsa ekran beklemesin.
  async function timed<T>(fn: string, args: Record<string, unknown>, client = pub): Promise<T> {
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

  const testProfiles = () => timed<RosterStudent[]>('teacher_test_profiles', { p_class_code: classCode }, sb)

  async function completeSnapshot(snapshot: PreviewSnapshot, cid: string) {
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
  }

  return {
    mode: 'canli',
    race: (token, action, answers) => timed('multiplication_race', { p_token: token, p_action: action, p_answers: answers }),
    tRaceRanks: () => timed('teacher_multiplication_ranks', { p_class_code: classCode }, sb),
    social: (token, req) => timed('student_social', {
      // Ücretsiz oyun gösteren eski ekranlar yeni maç başlatamaz veya kabul edemez.
      p_token: token, p_action: req.action + '2',
      p_target: 'target' in req ? req.target : null,
      p_game: 'game' in req ? req.game : null,
      p_pit: req.action === 'move' ? req.pit : null,
      p_version: req.action === 'move' ? req.version : null,
    }),
    async activity(token, kind, detail, peerId) {
      await deliver('student_activity', { p_event_id: uuid(), p_token: token, p_kind: kind, p_detail: detail ?? null, p_peer_id: peerId ?? null })
    },
    tActivity: async filter => timed('teacher_activity', {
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
      if (!response.error) return withDeviceDraft(response.data as StudentHome)
      if (response.error.code !== 'PGRST202') throw new Error(response.error.message)

      // 0033 kurulmadıysa eski öğrenci ekranını ve varsa 0030'dan açılışı al.
      const home = await srpc<StudentHome>('student_home', args)
      if (home.assignment) return withDeviceDraft(home)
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
      await timed('save_homework_progress', { p_token: token, p_assignment_id: assignmentId, p_changes: changes })
    },
    // 0044: puanı sunucu çözümden hesaplar; yanıt yalnız aynı sınıf ve seviyenin sırası. Otomatik yinelenmez.
    reviewRound: (token, assignmentId, picks) => timed<ReviewRankRow[]>('save_review_round', { p_token: token, p_assignment_id: assignmentId, p_picks: picks }),
    winterRound: (token, assignmentId, picks) => timed<ReviewRankRow[]>('save_winter_round', { p_token: token, p_assignment_id: assignmentId, p_picks: picks }),
    starRound: (token, assignmentId, picks) => timed<ReviewRankRow[]>('save_star_round', { p_token: token, p_assignment_id: assignmentId, p_picks: picks }),
    icePrizes: (token) => timed<IcePrizes | null>('student_ice_prizes', { p_token: token }),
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
    tTestProfiles: testProfiles,
    async tTestLogin(studentId, pin) {
      const result = await timed<{ test_profile?: TestProfile; snapshot?: PreviewSnapshot; prizes?: IcePrizes | null; code?: string }>(
        'teacher_test_login', { p_class_code: classCode, p_student_id: studentId, p_pin: pin }, sb,
      )
      if (!result.snapshot || result.test_profile?.me.id !== studentId || result.snapshot.home.me.id !== studentId) {
        throw new Error(result.code ?? 'YETKISIZ')
      }
      return { snapshot: await completeSnapshot(result.snapshot, await classId()), prizes: result.prizes ?? null }
    },
    async tStudents() {
      const cid = await classId()
      const rows = must(await sb.from('students').select('id,display_name,animal,grade,pin,gender').eq('class_id', cid).order('grade').order('display_name')) as Omit<TStudent, 'stars'>[]
      const [{ data: bal }, profiles] = await Promise.all([
        sb.rpc('teacher_star_balances', { p_class_id: cid }),
        testProfiles(),
      ])
      const tests = new Set(profiles.map(s => s.id))
      const map = new Map<string, number>((bal ?? []).map((b: { student_id: string; stars: number }) => [b.student_id, b.stars]))
      return rows.filter(r => !tests.has(r.id)).map(r => ({ ...r, stars: map.get(r.id) ?? 0 }))
    },
    async tPreview(studentId) {
      const cid = await classId()
      const snapshot = await rpc<PreviewSnapshot>('teacher_student_preview', { p_class_id: cid, p_student_id: studentId })
      return completeSnapshot(snapshot, cid)
    },
    async tAddStudent(s) { must(await sb.from('students').insert({ ...s, animal: 'none', class_id: await classId() })) },
    async tSetGender(id, gender: Gender | null) { must(await sb.from('students').update({ gender }).eq('id', id)) },
    async tDeleteStudent(id) { must(await sb.from('students').delete().eq('id', id)) },
    async tResetPin(id) { await rpc('teacher_reset_pin', { p_student_id: id }) },
    async tAssignments() {
      const cid = await classId()
      const fields = 'id,grade,title,opens_at,closes_at,questions'
      const withHistory = await sb.from('assignments').select(`${fields},previous_questions`)
        .eq('class_id', cid).order('opens_at', { ascending: false })
      if (withHistory.error?.code !== '42703' && withHistory.error?.code !== 'PGRST204') {
        return must(withHistory) as TAssignment[]
      }
      return must(await sb.from('assignments').select(fields)
        .eq('class_id', cid).order('opens_at', { ascending: false })) as TAssignment[]
    },
    async tSaveAssignment(a) {
      const row = {
        id: a.id, grade: a.grade, title: a.title, opens_at: a.opens_at, closes_at: a.closes_at,
        questions: a.questions, class_id: await classId(),
      }
      if (a.id) must(await sb.from('assignments').update(row).eq('id', a.id))
      else must(await sb.from('assignments').insert(row))
    },
    async tDeleteAssignment(id) { must(await sb.from('assignments').delete().eq('id', id)) },
    async tSubmissions(assignmentId) {
      return must(await sb.from('submissions').select('student_id,correct,total,stars_earned,source,answers,result_items,created_at').eq('assignment_id', assignmentId)) as TSubmission[]
    },
    async tAddPaper(assignmentId, studentId, correct) { await rpc('teacher_add_paper', { p_assignment_id: assignmentId, p_student_id: studentId, p_correct: correct }) },
    tProgress: assignmentId => timed<TProgress[]>('teacher_homework_progress', { p_assignment_id: assignmentId }, sb),
  }
}

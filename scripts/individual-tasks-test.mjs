import assert from 'node:assert/strict'
import test from 'node:test'
import { makeSupabaseApi } from '../src/data/supabaseApi.ts'
import { taskMediaFromClips, validateTaskMedia, validateTaskPayload } from '../src/data/taskMedia.ts'

test('individual task RPC payloads and teacher/student authentication stay separate', async (t) => {
  const anonKey = 'test-anon-key'
  const endpoint = 'https://test.invalid'
  const teacherAccessToken = 'test-teacher-access-token'
  const task = {
    id: 'task-id', title: 'Okuma ödevi', instruction: 'Metni oku. Kim geldi?\n\nCan geldi.',
    kind: 'audio', closes_at: '2026-12-22T10:00:00.000Z',
  }
  const studentTask = { ...task, submitted_at: null }
  const teacherTask = { ...task, recipients: [{ student_id: 'student-id', submitted_at: null }] }
  const media = 'data:audio/webm;base64,YQ=='
  const clips = [media, 'data:audio/ogg;base64,Yg==']
  const rpcCalls = []
  const fetchStub = t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    assert.equal(url.origin, endpoint)
    const auth = request.headers.get('Authorization')
    if (url.pathname === '/auth/v1/token') {
      return Response.json({
        access_token: teacherAccessToken,
        refresh_token: 'test-refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: 'teacher-id' },
      })
    }
    if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 })
    if (url.pathname === '/rest/v1/classes') {
      assert.equal(auth, 'Bearer ' + teacherAccessToken)
      assert.equal(url.searchParams.get('code'), 'eq.TEST')
      return Response.json({ id: 'class-id' })
    }

    const rpc = url.pathname.replace('/rest/v1/rpc/', '')
    const body = await request.json()
    rpcCalls.push([rpc, body])
    assert.equal(auth, 'Bearer ' + (rpc.startsWith('teacher_') ? teacherAccessToken : anonKey))
    if (rpc === 'student_tasks' && body.p_token === 'expired-token') {
      return Response.json({ code: 'P0001', message: 'OTURUM_YOK' }, { status: 400 })
    }
    const responses = {
      student_tasks: [studentTask],
      teacher_tasks: [teacherTask],
      teacher_task_clips: body.p_task_id === 'multi' ? clips : [media],
    }
    return Response.json(responses[rpc] ?? null)
  })

  const api = makeSupabaseApi(endpoint, anonKey, 'TEST')
  await api.teacherLogin('teacher@example.test', 'test-password')
  try {
    assert.deepEqual(await api.studentTasks('student-token'), [studentTask])
    await api.submitTask('student-token', task.id, media)
    await api.submitTask('student-token', 'multi', clips)
    await assert.rejects(api.submitTask('student-token', 'multi', ['invalid', media]), { message: 'MEDYA_GECERSIZ' })
    await assert.rejects(api.submitTask('student-token', 'multi', [media]), { message: 'MEDYA_GECERSIZ' })
    await assert.rejects(api.studentTasks('expired-token'), { message: 'OTURUM_YOK' })
    await api.tCreateTask({
      title: task.title, instruction: task.instruction, kind: task.kind,
      closes_at: task.closes_at, student_ids: ['student-id'],
    })
    await api.tCreateTask({
      title: 'Resim', instruction: 'Resim çiz.', kind: 'photo',
      closes_at: task.closes_at, student_ids: ['student-id'],
    })
    assert.deepEqual(await api.tTasks(), [teacherTask])
    assert.equal(await api.tTaskMedia(task.id, 'student-id'), media)
    assert.deepEqual(await api.tTaskMedia('multi', 'student-id'), clips)
    await api.tDeleteTask(task.id)
    await api.submit('student-token', 'weekly-id', { q1: 1 })
    assert.deepEqual(rpcCalls, [
      ['student_tasks', { p_token: 'student-token' }],
      ['submit_task', { p_token: 'student-token', p_task_id: task.id, p_media: media }],
      ['submit_task_clips', { p_token: 'student-token', p_task_id: 'multi', p_clips: clips }],
      ['student_tasks', { p_token: 'expired-token' }],
      ['teacher_create_audio_task', {
        p_class_id: 'class-id', p_student_ids: ['student-id'], p_title: task.title,
        p_instruction: task.instruction, p_expected_clips: 2, p_closes_at: task.closes_at,
      }],
      ['teacher_create_task', {
        p_class_id: 'class-id', p_student_ids: ['student-id'], p_title: 'Resim',
        p_instruction: 'Resim çiz.', p_kind: 'photo', p_closes_at: task.closes_at,
      }],
      ['teacher_tasks', { p_class_id: 'class-id' }],
      ['teacher_task_clips', { p_task_id: task.id, p_student_id: 'student-id' }],
      ['teacher_task_clips', { p_task_id: 'multi', p_student_id: 'student-id' }],
      ['teacher_delete_task', { p_task_id: task.id }],
      ['submit_assignment', { p_token: 'student-token', p_assignment_id: 'weekly-id', p_answers: { q1: 1 } }],
    ])
  } finally {
    await api.teacherLogout()
    fetchStub.mock.restore()
  }
})


test('Her klibin dosya sınırı ayrı uygulanır; dizi yalnız 2–16 geçerli ses dosyası içerir', () => {
  const audio = 'data:audio/webm;base64,YQ=='
  const jpeg = 'data:image/jpeg;base64,/9j/2Q=='
  const limit = 'data:audio/webm;base64,' + Buffer.alloc(1048576).toString('base64')
  const tooLarge = 'data:audio/webm;base64,' + Buffer.alloc(1048577).toString('base64')
  assert.doesNotThrow(() => validateTaskMedia('audio', [limit, limit]))
  assert.doesNotThrow(() => validateTaskMedia('audio', Array(16).fill(audio)))
  assert.doesNotThrow(() => validateTaskMedia('photo', jpeg))
  for (const invalid of [[], [audio], Array(17).fill(audio), [audio, tooLarge], [jpeg, jpeg], [audio, null], [audio, [audio]], Array(2), 'data:audio/webm;base64,', null]) {
    assert.throws(() => validateTaskPayload(invalid), { message: 'MEDYA_GECERSIZ' })
  }
  assert.throws(() => validateTaskMedia('photo', [audio, audio]), { message: 'MEDYA_GECERSIZ' })
  assert.equal(taskMediaFromClips([jpeg]), jpeg)
  assert.equal(taskMediaFromClips([audio]), audio)
  assert.deepEqual(taskMediaFromClips([audio, limit]), [audio, limit])
  for (const invalid of [null, audio, [], [[audio, audio]], [audio, null], [jpeg, audio]]) {
    assert.throws(() => taskMediaFromClips(invalid), { message: 'MEDYA_GECERSIZ' })
  }
})

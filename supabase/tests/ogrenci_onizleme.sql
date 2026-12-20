-- İzole test veritabanında 0039 sonrasında çalıştır. Veriler işlem sonunda geri alınır.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  v_rpc regprocedure := 'public.teacher_student_preview(uuid,uuid)';
  v_teacher uuid := gen_random_uuid();
  v_other_teacher uuid := gen_random_uuid();
  v_class uuid := gen_random_uuid();
  v_empty_class uuid := gen_random_uuid();
  v_other_class uuid := gen_random_uuid();
  v_student uuid := gen_random_uuid();
  v_planned_student uuid := gen_random_uuid();
  v_empty_student uuid := gen_random_uuid();
  v_other_student uuid := gen_random_uuid();
  v_open uuid := gen_random_uuid();
  v_planned uuid := gen_random_uuid();
  v_past uuid := gen_random_uuid();
  v_other_past uuid := gen_random_uuid();
  v_waiting_task uuid := gen_random_uuid();
  v_submitted_task uuid := gen_random_uuid();
  v_expired_task uuid := gen_random_uuid();
  v_foreign_task uuid := gen_random_uuid();
  v_other_task uuid := gen_random_uuid();
  v_questions jsonb := '[
    {"id":"q1","type":"mc","text":"Kesir sorusu","options":["1","2"],"answer":1,"explanation":"Kesir açıklaması"},
    {"id":"q2","type":"tf","text":"Doğru mu?","options":["Doğru","Yanlış"],"answer":0}
  ]';
  v_planned_title text := 'Matematik ve Türkçe 20.12.26–21.12.26 Kesirler / Noktalama';
  v_opens_at timestamptz := now() + interval '2 days';
  v_open_home jsonb;
  v_planned_home jsonb;
  v_tasks jsonb;
  v_preview jsonb;
  v_pair record;
  v_writes bigint;
begin
  assert has_function_privilege('authenticated', v_rpc, 'execute');
  assert not has_function_privilege('anon', v_rpc, 'execute');
  assert not has_function_privilege('disarida', v_rpc, 'execute');
  assert (select provolatile = 's' and prosecdef and proconfig = array['search_path=pg_catalog']
    from pg_proc where oid = v_rpc);
  assert has_function_privilege('anon', 'public.student_home_with_schedule(text)', 'execute');
  assert not has_function_privilege('authenticated', 'public.student_home_with_schedule(text)', 'execute');

  insert into auth.users (id) values (v_teacher), (v_other_teacher);
  insert into public.classes (id, name, code, teacher_id, goal_reward)
  values (v_class, 'Önizleme sınıfı', v_class::text, v_teacher, 'Sınıf ödülü'),
         (v_empty_class, 'Boş sınıf', v_empty_class::text, v_teacher, null),
         (v_other_class, 'Diğer sınıf', v_other_class::text, v_other_teacher, null);
  insert into public.students (id, class_id, display_name, animal, grade, pin, stars_bonus, equipped, gender)
  values (v_student, v_class, 'Açık ödevi olan öğrenci', 'none', 3, '1547', 50, '{"clothes":"clothes_jersey_vlahovic"}', 'erkek'),
         (v_planned_student, v_class, 'Planlı ödevi olan öğrenci', 'none', 4, '2873', 0, '{}', 'kiz'),
         (v_empty_student, v_empty_class, 'İlk girişini yapmamış öğrenci', 'none', 3, null, 0, '{}', null),
         (v_other_student, v_other_class, 'Diğer öğrenci', 'none', 3, null, 0, '{}', null);
  insert into public.student_sessions (student_id, token)
  values (v_student, 'onizleme_test_acik_oturum'), (v_planned_student, 'onizleme_test_planli_oturum');

  insert into public.assignments (id, class_id, grade, title, opens_at, closes_at, questions)
  values (v_open, v_class, 3, 'Güncel ödev', now(), now() + interval '1 day', v_questions),
         (gen_random_uuid(), v_class, 3, 'Daha eski açık ödev', now() - interval '1 day', now() + interval '1 day', v_questions),
         (gen_random_uuid(), v_class, 3, 'Daha sonra açılacak ödev', v_opens_at, v_opens_at + interval '2 days', v_questions),
         (v_planned, v_class, 4, v_planned_title, v_opens_at, v_opens_at + interval '2 days', v_questions),
         (gen_random_uuid(), v_class, 4, 'Daha uzaktaki ödev', v_opens_at + interval '1 day', v_opens_at + interval '2 days', v_questions),
         (gen_random_uuid(), v_other_class, 4, 'Diğer sınıfın planlı ödevi', now() + interval '1 day', v_opens_at, v_questions),
         (v_past, v_class, 3, 'Kapanmış ödev', now() - interval '5 days', now() - interval '3 days', v_questions),
         (v_other_past, v_other_class, 3, 'Diğer sınıfın kapanmış ödevi', now() - interval '5 days', now() - interval '1 day', v_questions);
  insert into public.submissions (assignment_id, student_id, answers, correct, total, stars_earned, source, result_items, created_at)
  values (v_open, v_student, '{"q1":1}', 1, 2, 11, 'online', '[{"id":"q1","given":1,"answer":1,"ok":true}]', now()),
         (v_past, v_student, '{}', 0, 2, 10, 'kagit', '[]', now() - interval '4 days'),
         (v_other_past, v_other_student, '{}', 0, 2, 10, 'kagit', '[]', now() - interval '3 days');
  insert into public.purchases (student_id, item_id, price_paid)
  values (v_student, 'clothes_jersey_vlahovic', 35);

  if to_regprocedure('public.teacher_create_audio_task(uuid,uuid[],text,text,timestamptz,integer)') is null then
    insert into odev_private.individual_tasks (id, class_id, title, instruction, kind, closes_at)
    values (v_waiting_task, v_class, 'Açık görev', 'Fotoğraf çek.', 'photo', v_opens_at),
           (v_submitted_task, v_class, 'Teslim edilen görev', 'Metni oku.', 'audio', v_opens_at),
           (v_expired_task, v_class, 'Kapanan görev', 'Fotoğraf çek.', 'photo', now() - interval '1 day'),
           (v_foreign_task, v_other_class, 'Diğer sınıfın görevi', 'Fotoğraf çek.', 'photo', v_opens_at),
           (v_other_task, v_class, 'Diğer öğrencinin görevi', 'Metni oku.', 'audio', v_opens_at);
  else
    insert into odev_private.individual_tasks (id, class_id, title, instruction, kind, closes_at, expected_clips)
    values (v_waiting_task, v_class, 'Açık görev', 'Fotoğraf çek.', 'photo', v_opens_at, null),
           (v_submitted_task, v_class, 'Teslim edilen görev', 'Metni oku.', 'audio', v_opens_at, 1),
           (v_expired_task, v_class, 'Kapanan görev', 'Fotoğraf çek.', 'photo', now() - interval '1 day', null),
           (v_foreign_task, v_other_class, 'Diğer sınıfın görevi', 'Fotoğraf çek.', 'photo', v_opens_at, null),
           (v_other_task, v_class, 'Diğer öğrencinin görevi', 'Metni oku.', 'audio', v_opens_at, 1);
  end if;
  insert into odev_private.individual_task_recipients (task_id, student_id, submitted_at)
  values (v_waiting_task, v_student, null), (v_submitted_task, v_student, now()),
         (v_expired_task, v_student, null), (v_foreign_task, v_student, null),
         (v_other_task, v_planned_student, null);
  insert into odev_private.individual_task_media (task_id, student_id, mime, content, expires_at)
  values (v_submitted_task, v_student, 'audio/webm', decode('00112233', 'hex'), v_opens_at);
  insert into odev_private.classmate_messages (client_id, class_id, sender_id, recipient_id, body, status, delivered_at, expires_at)
  values (gen_random_uuid(), v_class, v_planned_student, v_student, 'Önizlemede görünmeyecek mesaj', 'approved', now(), v_opens_at);
  insert into public.login_attempts (student_id) values (v_student);

  select sum(n_tup_ins + n_tup_upd + n_tup_del)::bigint into v_writes
  from pg_stat_xact_user_tables where schemaname in ('public', 'odev_private');

  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  perform set_config('role', 'anon', true);
  begin
    perform public.teacher_student_preview(v_class, v_student);
    raise exception 'Anonim rol önizlemeyi okuyabildi';
  exception when insufficient_privilege then null;
  end;
  v_open_home := public.student_home_with_schedule('onizleme_test_acik_oturum');
  v_planned_home := public.student_home_with_schedule('onizleme_test_planli_oturum');
  v_tasks := public.student_tasks('onizleme_test_acik_oturum');

  perform set_config('role', 'authenticated', true);
  v_preview := public.teacher_student_preview(v_class, v_student);
  assert array(select key from jsonb_object_keys(v_preview) as key order by key) =
    array['home', 'practice', 'tasks'];
  assert v_preview->'home' = v_open_home, 'Öğrenci ekranıyla aynı';
  assert v_preview#>>'{home,past,0,title}' = 'Kapanmış ödev';
  assert v_preview#>>'{home,assignment,id}' = v_open::text;
  assert (v_preview#>'{home,assignment,questions,0}') ?& array['id', 'type', 'text', 'options'];
  assert not (v_preview#>'{home,assignment,questions,0}') ?| array['answer', 'explanation'];
  assert v_preview#>>'{home,my_result,correct}' = '1';
  assert not (v_preview->'home') ? 'next_opens_at';
  assert v_preview#>>'{practice,id}' = v_open::text;
  assert v_preview#>'{practice,questions}' = v_questions;
  assert v_preview->'tasks' = v_tasks and jsonb_array_length(v_tasks) = 2;
  assert v_preview#>>'{tasks,0,id}' = v_waiting_task::text and v_preview#>'{tasks,0,submitted_at}' = 'null'::jsonb;
  assert v_preview#>>'{tasks,1,id}' = v_submitted_task::text and v_preview#>'{tasks,1,submitted_at}' <> 'null'::jsonb;
  assert v_preview::text not like '%Önizlemede görünmeyecek mesaj%';
  assert v_preview::text not like '%onizleme_test_acik_oturum%';
  assert not (v_preview#>'{home,me}') ?| array['pin', 'has_pin', 'token', 'session'];

  v_preview := public.teacher_student_preview(v_class, v_planned_student);
  assert v_preview->'home' = v_planned_home and v_preview#>'{home,assignment}' = 'null'::jsonb;
  assert (v_preview#>>'{home,next_opens_at}')::timestamptz = v_opens_at;
  assert v_preview#>'{home,next_topics}' = '["Kesirler","Noktalama"]';
  assert v_preview#>>'{practice,id}' = v_planned::text and v_preview#>'{practice,questions}' = v_questions;
  assert v_preview#>>'{tasks,0,id}' = v_other_task::text and jsonb_array_length(v_preview->'tasks') = 1;

  v_preview := public.teacher_student_preview(v_empty_class, v_empty_student);
  assert v_preview#>>'{home,me,id}' = v_empty_student::text;
  assert v_preview#>'{home,next_opens_at}' = 'null'::jsonb and not (v_preview->'home') ? 'next_topics';
  assert v_preview#>'{home,assignment}' = 'null'::jsonb and v_preview#>'{home,my_result}' = 'null'::jsonb;
  assert v_preview->'tasks' = '[]'::jsonb and v_preview->'practice' = 'null'::jsonb;

  for v_pair in select * from (values
    (v_empty_class, v_student), (v_class, v_other_student), (v_other_class, v_other_student),
    (v_class, gen_random_uuid()), (null, v_student), (v_class, null)
  ) as invalid(class_id, student_id) loop
    begin
      perform public.teacher_student_preview(v_pair.class_id, v_pair.student_id);
      raise exception 'Yetkisiz sınıf veya öğrenciye önizleme açıldı';
    exception when raise_exception then
      if sqlerrm <> 'YETKISIZ' then raise; end if;
    end;
  end loop;

  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.teacher_student_preview(v_class, v_student);
    raise exception 'Öğretmen kimliği olmadan önizleme açıldı';
  exception when raise_exception then
    if sqlerrm <> 'YETKISIZ' then raise; end if;
  end;

  perform set_config('role', 'none', true);
  assert v_writes = (select sum(n_tup_ins + n_tup_upd + n_tup_del)::bigint
    from pg_stat_xact_user_tables where schemaname in ('public', 'odev_private')),
    'Önizleme sırasında veritabanına yazıldı';
end;
$$;

rollback;
select '0039 öğretmen yetkisi, açık ve planlı ödev, bireysel görev kapsamı ve salt okuma geçti' as ogrenci_onizleme;
